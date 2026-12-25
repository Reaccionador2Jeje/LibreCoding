"""Browser smoke tests. Run with a static HTTP server and Playwright Chromium."""
import os, re, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = os.environ.get("LC_URL", "http://127.0.0.1:8765")
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
    page = browser.new_page(viewport={"width":1440,"height":960}, accept_downloads=True)
    page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(url) or route.request.url.startswith(("data:","blob:")) else route.abort())
    errors=[]
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url+"/index.html",wait_until="domcontentloaded")
    expect(page.locator("[data-lesson-count]")).to_have_text("1000")
    page.goto(url+"/aprender.html?lang=rust",wait_until="domcontentloaded")
    expect(page.locator("#lesson-nav .lesson-group")).to_have_count(1)
    page.locator("#level-filter").select_option("Avanzado")
    page.locator("#activity-filter").select_option("build")
    assert page.locator("#lesson-nav .lesson-list a").count()>0
    page.goto(url+"/aprender.html?lesson=js-v2-03",wait_until="domcontentloaded")
    expect(page.locator(".lesson-header h1")).to_have_text("Parámetros rest")
    page.get_by_text("Ver pista",exact=True).click()
    expect(page.locator(".lesson-hint p")).to_be_visible()
    page.get_by_role("link",name="Abrir en el IDE").click()
    expect(page.locator("#lesson-title")).to_have_text("Parámetros rest")
    page.locator("#test-code").click()
    expect(page.locator("#run-status")).to_have_text("Pruebas pendientes",timeout=12000)
    page.locator("#code-editor").fill("function media(...numeros) {return numeros.length ? numeros.reduce((s,n)=>s+n,0)/numeros.length : null;}")
    page.locator("#test-code").click()
    expect(page.locator("#run-status")).to_have_text("Pruebas superadas",timeout=12000)
    expect(page.locator("#console")).to_contain_text("Todas las pruebas pasaron")
    expect(page.locator("#lesson-title")).to_contain_text("✓")
    # Local persistence, no automatic execution.
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#code-editor")).to_have_value(re.compile("function media"))
    page.locator("#code-editor").fill('console.log("hola consola");')
    page.locator("#run-code").click()
    expect(page.locator("#console")).to_contain_text("hola consola")
    expect(page.locator("#run-status")).to_have_text("Ejecución terminada")
    # Network and origin access blocked in worker.
    page.locator("#code-editor").fill('console.log(typeof document, typeof localStorage); try { await fetch("'+url+'/index.html"); console.log("FALLO"); } catch (e) { console.log("bloqueado"); }')
    page.locator("#run-code").click()
    expect(page.locator("#console")).to_contain_text("undefined undefined")
    expect(page.locator("#console")).to_contain_text("bloqueado")
    expect(page.locator("#console")).not_to_contain_text("FALLO")
    # Infinite loop terminates without freezing the page.
    page.locator("#code-editor").fill("while(true) {}")
    page.locator("#run-code").click()
    expect(page.locator("#run-status")).to_have_text("Tiempo agotado",timeout=10000)
    # Create nested file, list, rename, find, export and reimport.
    page.once("dialog", lambda d: d.accept("src/prueba.js"))
    page.locator("#new-file").click()
    expect(page.locator("#active-path")).to_have_text("src/prueba.js")
    page.locator("#code-editor").fill('console.log("archivo");')
    page.once("dialog",lambda d:d.accept("src/util.js"))
    page.locator("#rename-file").click()
    expect(page.locator("#active-path")).to_have_text("src/util.js")
    page.locator("#terminal-input").fill("ls")
    page.locator("#terminal-input").press("Enter")
    expect(page.locator("#console")).to_contain_text("src/util.js")
    page.locator("#find-toggle").click();page.locator("#find-text").fill("archivo");page.locator("#find-next").click()
    assert page.locator("#code-editor").evaluate("(e) => e.value.slice(e.selectionStart,e.selectionEnd)")=="archivo"
    with tempfile.TemporaryDirectory() as tmp:
        with page.expect_download() as dl: page.locator("#export-project").click()
        zip_path=Path(tmp)/"prueba.zip";dl.value.save_as(zip_path)
        import zipfile
        with zipfile.ZipFile(zip_path) as z:
            assert "src/util.js" in z.namelist()
            assert b"archivo" in z.read("src/util.js")
        page.locator("#import-file").set_input_files(zip_path)
        expect(page.locator("#run-status")).to_contain_text("Proyecto importado")
        expect(page.locator("#file-tree")).to_contain_text("util.js")
        compressed=Path(tmp)/"comprimido.zip"
        with zipfile.ZipFile(compressed,"w",compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr("src/main.js","console.log('comprimido');")
        page.locator("#import-file").set_input_files(compressed)
        expect(page.locator("#file-tree")).to_contain_text("main.js")
        invalid=Path(tmp)/"invalido.zip"
        with zipfile.ZipFile(invalid,"w") as z:
            z.writestr("../escape.js","")
        page.locator("#import-file").set_input_files(invalid)
        expect(page.locator("#run-status")).to_have_text("Error")
    # Web template and sandboxed DOM preview.
    page.locator("#project-select").select_option(label="Mi proyecto")
    page.locator("#run-code").click()
    expect(page.frame_locator("#web-preview").locator("h1")).to_have_text("Mi primera página")
    page.frame_locator("#web-preview").get_by_role("button",name="Saludar").click()
    expect(page.locator("#console")).to_contain_text("¡Hola, mundo!")
    page.locator("#stop-code").click()
    expect(page.locator("#web-preview")).to_be_hidden()
    page.locator("#open-blocks").click()
    expect(page.locator("#block-dialog")).to_be_visible()
    page.locator("#block-run").click()
    expect(page.locator("#block-output")).to_contain_text("Programa terminado.",timeout=10000)
    expect(page.locator("#block-variables")).to_contain_text('"puntos": 4')
    page.locator("#block-generate").click()
    expect(page.locator("#file-tree")).to_contain_text("bloques.js")
    expect(page.locator("#active-path")).to_have_text("bloques.html")
    page.locator("#code-editor").fill("cons")
    page.locator("#code-editor").press("Control+Space")
    expect(page.locator("#suggestions")).to_be_visible()
    page.locator("#suggestions").get_by_role("button",name="const",exact=True).click()
    expect(page.locator("#code-editor")).to_have_value("const")
    page.screenshot(path="/tmp/lc-ide-desktop.png",full_page=True)
    page.set_viewport_size({"width":390,"height":844})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    page.screenshot(path="/tmp/lc-ide-mobile.png",full_page=True)
    assert not errors,errors
    browser.close()
print("Browser smoke tests passed")
