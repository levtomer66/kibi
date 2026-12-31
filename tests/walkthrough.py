from playwright.sync_api import sync_playwright
import urllib.request
O="/tmp/shots/"; import os; os.makedirs(O,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-gl=swiftshader","--enable-unsafe-swiftshader","--no-proxy-server"])
    c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=1.5,has_touch=True,locale="he-IL",timezone_id="Asia/Jerusalem",geolocation={"latitude":32.0765,"longitude":34.7760},permissions=["geolocation"])
    g=c.new_page(); g.on("console",lambda m:print("CONSOLE",m.type,m.text[:200]) if m.type in("error","warning") else None); g.on("pageerror",lambda e:print("PAGEERR",e))
    g.goto("http://localhost:3100"); g.wait_for_timeout(5000); g.screenshot(path=O+"1home.png")
    print("buses",g.locator(".bus.maplibregl-marker").count())
    # tap stop by projected position near center: Dizengoff center 32.0755,34.7752 at zoom 15.5
    import math
    def px(la,lo,z=15.5,cla=32.0765,clo=34.7760):
        s=512*2**z; f=lambda a:(1-math.asinh(math.tan(math.radians(a)))/math.pi)/2*s
        return 195+(lo-clo)/360*s, 422-152+f(la)-f(cla)
    g.mouse.click(*px(32.0755,34.7752)); g.wait_for_timeout(2500); g.screenshot(path=O+"2stop.png")
    print(g.locator("h1").all_inner_texts())
    g.get_by_role("button",name="☆ שמירה").click(); g.locator(".board button").first.click(); g.wait_for_timeout(1800); g.screenshot(path=O+"3line.png")
    print("line buses",g.locator(".bus.maplibregl-marker").count())
    g.get_by_role("button",name="חזרה").click(); g.get_by_role("button",name="לאן נוסעים?").click()
    g.get_by_label("לאן").fill("תחנה מרכזית"); g.wait_for_timeout(1500); g.screenshot(path=O+"4search.png")
    print("results",g.locator(".found li").count())
    g.locator(".found button").first.click(); g.get_by_role("button",name="שמירה כבית").click()
    g.get_by_role("button",name="הצגת מסלולים").click(); g.wait_for_timeout(1500); g.screenshot(path=O+"5plan.png")
    g.locator(".trips button").first.click(); g.wait_for_timeout(2500); g.screenshot(path=O+"6trip.png")
    g.get_by_role("button",name="איפה האוטובוס?").click(); g.wait_for_timeout(1500); print("trip buses",g.locator(".bus.maplibregl-marker").count())
    g.get_by_role("button",name="תשלום").click(); g.wait_for_timeout(300); g.screenshot(path=O+"7pay.png")
    g.reload(); g.wait_for_timeout(3000); print("saved", g.locator(".chip").first.inner_text(), g.locator(".rows li").count())
    print("overflow",g.evaluate("document.documentElement.scrollWidth>innerWidth"))
    urllib.request.build_opener(urllib.request.ProxyHandler({})).open("http://localhost:4001/down?v=1")
    g.goto("http://localhost:3100/status"); g.wait_for_timeout(2000); g.screenshot(path=O+"8status.png")
    g.goto("http://localhost:3100"); g.wait_for_timeout(4000); g.screenshot(path=O+"9down.png")
    urllib.request.build_opener(urllib.request.ProxyHandler({})).open("http://localhost:4001/down?v=0")
    d=b.new_context(viewport={"width":1200,"height":760},locale="he-IL").new_page(); d.goto("http://localhost:3100"); d.wait_for_timeout(4000); d.screenshot(path=O+"10desk.png")
