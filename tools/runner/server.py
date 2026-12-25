#!/usr/bin/env python3
"""Loopback-only LibreCoding native compiler. Never expose this server publicly.

Learner code runs in disposable Docker containers. Only project text files are
mounted, never credentials, the Docker socket, or the repository itself.
"""
from __future__ import annotations
import argparse
import json
import os
import re
import secrets
import subprocess
import tempfile
import threading
import time
from dataclasses import dataclass
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
MAX_BODY = 2_500_000
MAX_TOTAL = 2_000_000
MAX_FILE = 300_000
MAX_OUTPUT = 65_536
TIMEOUT = 40
MAX_JOBS = 1
PATH_SEG = re.compile(r"^[^<>:\"|?*\x00-\x1f]+$")
JOB_ID = re.compile(r"^[A-Za-z0-9_-]{8,80}$")
@dataclass(frozen=True)
class Runtime:
    image: str
    suffixes: tuple[str, ...]
    script: str
    multifile: bool = False
    memory: str = "512m"

RUNTIMES = {
    "c": Runtime("gcc:14", (".c",), 'gcc -std=c17 -Wall -Wextra "$@" -I/work -o /tmp/lc-app && /tmp/lc-app', True),
    "cpp": Runtime("gcc:14", (".cpp", ".cc", ".cxx"), 'g++ -std=c++20 -Wall -Wextra "$@" -I/work -o /tmp/lc-app && /tmp/lc-app', True),
    "rust": Runtime("rust:1.85-slim", (".rs",), 'rustc --edition=2021 "$1" -o /tmp/lc-app && /tmp/lc-app', memory="768m"),
    "go": Runtime("golang:1.24", (".go",), 'go run "$@"', True, "768m"),
    "java": Runtime("eclipse-temurin:21-jdk", (".java",), 'main="$(basename "$1" .java)"; mkdir /tmp/classes; javac -d /tmp/classes "$@" && java -Xmx256m -cp /tmp/classes "$main"', True, "768m"),
    "ruby": Runtime("ruby:3.3-slim", (".rb",), 'ruby "$1"'),
    "php": Runtime("php:8.3-cli", (".php",), 'php "$1"'),
    "bash": Runtime("bash:5.2", (".sh",), 'bash "$1"'),
    "swift": Runtime("swift:6.0", (".swift",), 'swiftc "$@" -o /tmp/lc-app && /tmp/lc-app', True, "1024m"),
    "csharp": Runtime("mcr.microsoft.com/dotnet/sdk:9.0", (".cs",), 'dotnet new console --framework net9.0 --no-restore -o /tmp/lcapp >/dev/null && rm /tmp/lcapp/Program.cs && for f in "$@"; do mkdir -p "/tmp/lcapp/$(dirname "$f")"; cp "$f" "/tmp/lcapp/$f"; done && mkdir /tmp/empty && dotnet restore /tmp/lcapp --source /tmp/empty --ignore-failed-sources >/dev/null && dotnet run --project /tmp/lcapp --no-restore', True, "1024m"),
    "kotlin": Runtime("librecoding/kotlin:local", (".kt",), 'kotlinc "$@" -include-runtime -d /tmp/lc-app.jar && java -Xmx256m -jar /tmp/lc-app.jar', True, "1024m"),
    "assembly": Runtime("librecoding/assembly:local", (".asm",), 'nasm -f elf64 "$1" -o /tmp/lc-app.o && ld /tmp/lc-app.o -o /tmp/lc-app && /tmp/lc-app'),
}

def safe_path(name):
    if not isinstance(name, str) or not name or len(name) > 240 or "\\" in name:
        raise ValueError("Ruta inválida")
    pieces = name.split("/")
    if len(pieces) > 16 or any(p in {"", ".", "..", "__proto__", "constructor", "prototype"} or not PATH_SEG.fullmatch(p) for p in pieces):
        raise ValueError("Usa rutas relativas válidas")
    return name

def validate_request(data):
    if not isinstance(data, dict):
        raise ValueError("Solicitud inválida")
    entries = data.get("files")
    lang = data.get("language")
    if lang not in RUNTIMES or not isinstance(entries, dict) or not 1 <= len(entries) <= 200:
        raise ValueError("Lenguaje o archivos no compatibles")
    fs, total = {}, 0
    for name, text in entries.items():
        path = safe_path(name)
        if not isinstance(text, str) or "\x00" in text:
            raise ValueError("Solo archivos de texto UTF-8")
        size = len(text.encode("utf-8"))
        total += size
        if size > MAX_FILE or total > MAX_TOTAL:
            raise ValueError("Proyecto demasiado grande")
        fs[path] = text
    for name in fs:
        parts = name.split("/")
        if any("/".join(parts[:i]) in fs for i in range(1,len(parts))):
            raise ValueError("Un archivo no puede ser carpeta")
    entry = safe_path(data.get("entry"))
    if entry not in fs or not entry.lower().endswith(RUNTIMES[lang].suffixes):
        raise ValueError("Archivo de entrada no compatible")
    stdin = data.get("stdin", "")
    if not isinstance(stdin, str) or len(stdin.encode("utf-8")) > 8192:
        raise ValueError("Entrada demasiado grande")
    job = data.get("job")
    if not isinstance(job, str) or not JOB_ID.fullmatch(job):
        raise ValueError("Identificador inválido")
    return lang, fs, entry, stdin, job

def command(language, fs, entry, host_dir, container_name):
    rt = RUNTIMES[language]
    sources = [entry]
    if rt.multifile:
        sources += sorted(p for p in fs if p != entry and p.lower().endswith(rt.suffixes))
    return [
        "docker","run","--rm","-i","--name",container_name,"--pull=never",
        "--network=none","--read-only","--cap-drop=ALL",
        "--security-opt=no-new-privileges:true","--pids-limit=96",
        "--memory="+rt.memory,"--memory-swap="+rt.memory,"--cpus=1",
        "--user=65534:65534","--workdir=/work",
        "--tmpfs","/work:rw,exec,nosuid,nodev,size=96m,mode=1777",
        "--tmpfs","/tmp:rw,exec,nosuid,nodev,size=192m,mode=1777",
        "--mount",f"type=bind,source={host_dir},target=/src,readonly",
        "--env","HOME=/tmp","--env","GOCACHE=/tmp/gocache",
        "--env","GOPATH=/tmp/gopath","--env","GOTOOLCHAIN=local","--env","GOPROXY=off","--env","CGO_ENABLED=0",
        "--env","DOTNET_CLI_HOME=/tmp","--env","DOTNET_SKIP_FIRST_TIME_EXPERIENCE=1",
        "--env","DOTNET_CLI_TELEMETRY_OPTOUT=1","--env","NUGET_PACKAGES=/tmp/nuget",
        "--entrypoint","/bin/sh",rt.image,"-c","cp -r /src/. /work/ && "+rt.script,
        "lc-runner",*["./"+p for p in sources]
    ]

def remove_container(name):
    try:
        subprocess.run(["docker","rm","-f",name],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=8,check=False)
    except (OSError,subprocess.TimeoutExpired):
        pass

class Jobs:
    def __init__(self):
        self.lock=threading.Lock()
        self.active={}
    def reserve(self, job):
        with self.lock:
            if job in self.active or len(self.active)>=MAX_JOBS:
                raise ValueError("Compilador ocupado; espera o detén la ejecución")
            name="lc-"+secrets.token_hex(12)
            cancel=threading.Event()
            self.active[job]=(name,cancel)
        return name,cancel
    def stop(self,job):
        with self.lock:
            item=self.active.get(job)
            if item:item[1].set()
        if item:remove_container(item[0])
        return bool(item)
    def finish(self,job):
        with self.lock:
            self.active.pop(job,None)

JOBS=Jobs()

def execute(data):
    language,fs,entry,stdin,job=validate_request(data)
    name,cancel=JOBS.reserve(job)
    try:
        with tempfile.TemporaryDirectory(prefix="lc-run-") as temp:
            source=Path(temp)
            os.chmod(source,0o755)
            for filename,text in fs.items():
                dst=source/filename
                dst.parent.mkdir(parents=True,exist_ok=True)
                dst.write_text(text,encoding="utf-8")
                dst.chmod(0o644)
            cmd=command(language,fs,entry,temp,name)
            try:
                proc=subprocess.Popen(cmd,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
            except FileNotFoundError:
                return {"output":"Docker no está instalado o no está en PATH.","exitCode":127,"status":"error"}
            result=bytearray()
            overflow=threading.Event()
            def read_output():
                while True:
                    chunk=proc.stdout.read1(4096)
                    if not chunk:break
                    remaining=MAX_OUTPUT-len(result)
                    result.extend(chunk[:remaining])
                    if len(chunk)>remaining:
                        overflow.set();break
            def send_input():
                try:
                    proc.stdin.write(stdin.encode("utf-8"));proc.stdin.close()
                except (BrokenPipeError,OSError):
                    pass
            worker=threading.Thread(target=read_output,daemon=True);worker.start()
            threading.Thread(target=send_input,daemon=True).start()
            deadline=time.monotonic()+TIMEOUT
            status="completed"
            while proc.poll() is None:
                if cancel.is_set():status="cancelled";break
                if overflow.is_set():status="output-limit";break
                if time.monotonic()>deadline:status="timeout";break
                time.sleep(.05)
            if status!="completed":
                remove_container(name)
                if proc.poll() is None:proc.kill()
            proc.wait(timeout=5)
            worker.join(timeout=2)
            if overflow.is_set() and status=="completed":status="output-limit"
            if cancel.is_set():status="cancelled"
            return {"output":bytes(result).decode("utf-8",errors="replace"),"exitCode":proc.returncode,"status":status,"image":RUNTIMES[language].image}
    finally:
        remove_container(name)
        JOBS.finish(job)

class Handler(SimpleHTTPRequestHandler):
    server_version="LibreCodingLocalRunner/1"
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
    def valid_host(self):
        return self.headers.get("Host") in {f"127.0.0.1:{self.server.server_port}",f"localhost:{self.server.server_port}"}
    def json_response(self,status,obj):
        data=json.dumps(obj,ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type","application/json; charset=utf-8")
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Content-Length",str(len(data)))
        self.end_headers()
        try:self.wfile.write(data)
        except (BrokenPipeError,ConnectionResetError):pass
    def do_GET(self):
        if not self.valid_host():return self.json_response(403,{"error":"Host inválido"})
        route=urlsplit(self.path).path
        if route=="/api/ide/runtime":
            return self.json_response(200,{"token":self.server.runner_token,"languages":{k:{"image":v.image,"suffixes":v.suffixes} for k,v in RUNTIMES.items()},"timeout":TIMEOUT})
        # Do not serve private configuration or arbitrary repository directories.
        if route not in {"/","/index.html","/aprender.html","/editor.html","/playground.html","/comunidad.html","/cuenta.html","/README.md","/LICENSE","/SECURITY.md","/CONTRIBUTING.md","/CODE_OF_CONDUCT.md"} and not route.startswith("/assets/") and not route.startswith("/docs/"):
            return self.json_response(404,{"error":"No encontrado"})
        from urllib.parse import unquote
        if any(p.startswith(".") for p in unquote(route).split("/") if p):
            return self.json_response(403,{"error":"Ruta inválida"})
        return super().do_GET()
    def list_directory(self,path):
        return self.json_response(404,{"error":"No encontrado"})
    def do_POST(self):
        origin=self.headers.get("Origin")
        if not self.valid_host() or origin!=f"http://{self.headers.get('Host')}" or not secrets.compare_digest(self.headers.get("X-LC-Runner-Token",""),self.server.runner_token):
            return self.json_response(403,{"error":"Solo se permiten peticiones desde el IDE local"})
        if self.headers.get("Content-Type","").split(";")[0]!="application/json":
            return self.json_response(415,{"error":"Se requiere JSON"})
        try:
            size=int(self.headers.get("Content-Length","0"))
            if not 0<size<=MAX_BODY:return self.json_response(413,{"error":"Solicitud demasiado grande"})
            data=json.loads(self.rfile.read(size))
            if self.path=="/api/ide/run":return self.json_response(200,execute(data))
            if self.path=="/api/ide/cancel":
                job=data.get("job") if isinstance(data,dict) else None
                if not isinstance(job,str) or not JOB_ID.fullmatch(job):raise ValueError("ID inválido")
                return self.json_response(200,{"cancelled":JOBS.stop(job)})
            return self.json_response(404,{"error":"No encontrado"})
        except (ValueError,UnicodeError,TypeError) as e:return self.json_response(400,{"error":str(e)})
        except Exception:return self.json_response(500,{"error":"Falló el compilador local; revisa el servicio Docker"})
    def do_OPTIONS(self):self.json_response(403,{"error":"Sin CORS"})
    def do_HEAD(self):
        # No separate HEAD surface exposing otherwise hidden files.
        self.send_error(405)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port",type=int,default=8766)
    args=parser.parse_args()
    server=ThreadingHTTPServer(("127.0.0.1",args.port),Handler)
    server.runner_token=secrets.token_hex(32)
    print(f"LibreCoding local: http://127.0.0.1:{args.port}/editor.html",flush=True)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
if __name__=="__main__":main()
