"""Unit tests, loopback HTTP tests, and optional real C/C++ Docker integration."""
import json
import os
import sys
import threading
import unittest
from http.client import HTTPConnection
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tools/runner"))
import server

def request(language="c",files=None,entry="main.c"):
    return {"language":language,"files":files or {"main.c":"int main(void){return 0;}"},"entry":entry,"stdin":"","job":"test-job-123456"}

class RunnerTest(unittest.TestCase):
    def test_validation(self):
        self.assertEqual(server.validate_request(request())[2],"main.c")
        for p in ("../evil.c","/tmp/evil.c","a/../../evil.c","a\\b.c","constructor","a/","../x"):
            with self.assertRaises(ValueError):
                server.safe_path(p)
        for invalid in (request("sh"),request(files={"main.c":"\x00"}),request(files={"main.c":"x","main.c/foo":"x"}),request(entry="missing.c")):
            with self.assertRaises(ValueError): server.validate_request(invalid)
    def test_command(self):
        c=server.command("c",{"src/main.c":"","src/helper.c":""},"src/main.c","/tmp/a","lc-test")
        for flag in ("--network=none","--read-only","--cap-drop=ALL","--user=65534:65534","--pull=never","--pids-limit=96"):
            self.assertIn(flag,c)
        self.assertEqual(c[-2:],["./src/main.c","./src/helper.c"])
        self.assertNotIn("--privileged",c)
        self.assertNotIn("/var/run/docker.sock",str(c))
    def test_http(self):
        s=server.ThreadingHTTPServer(("127.0.0.1",0),server.Handler)
        s.runner_token="test-token"
        t=threading.Thread(target=s.serve_forever,daemon=True);t.start()
        origin=f"http://127.0.0.1:{s.server_port}"
        def call(method,path,headers=None,body=None):
            conn=HTTPConnection("127.0.0.1",s.server_port,timeout=5)
            conn.request(method,path,body=body,headers=headers or {})
            r=conn.getresponse();status=r.status;data=r.read();conn.close();return status,data
        try:
            status,data=call("GET","/api/ide/runtime")
            self.assertEqual(status,200)
            self.assertEqual(json.loads(data)["token"],"test-token")
            self.assertEqual(call("GET","/tools/runner/server.py")[0],404)
            self.assertEqual(call("GET","/api/ide/runtime",{"Host":"evil.example"})[0],403)
            self.assertEqual(call("POST","/api/ide/run",{"Content-Type":"application/json","Origin":"https://evil.example"},"{}")[0],403)
            h={"Content-Type":"application/json","Origin":origin,"X-LC-Runner-Token":s.runner_token}
            self.assertEqual(call("POST","/api/ide/run",h,"{}")[0],400)
            self.assertEqual(call("POST","/api/ide/cancel",h,json.dumps({"job":"none-1234"}))[0],200)
        finally:
            s.shutdown();s.server_close();t.join()
    @unittest.skipUnless(os.getenv("LC_TEST_DOCKER")=="1","Docker integration explicitly enabled")
    def test_docker(self):
        result=server.execute(request(files={"main.c":'#include <stdio.h>\n#include <unistd.h>\nint main(void){printf("C %d uid=%d\\n", 6*7, (int)getuid()); return 0;}'}))
        self.assertEqual(result["exitCode"],0,result)
        self.assertIn("C 42 uid=65534",result["output"])
        result=server.execute(request("cpp",{"main.cpp":'#include <iostream>\nint main(){std::cout << "CPP " << 6*7;}'}, "main.cpp"))
        self.assertEqual(result["exitCode"],0,result)
        self.assertIn("CPP 42",result["output"])
if __name__=="__main__":unittest.main(verbosity=2)
