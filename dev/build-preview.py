# 產生本地預覽頁面 dev/preview.html
# 做法：把模擬的 Apps Script 環境和 src/Code.gs 放進 src/Index.html 的最前面。
# 用法：python3 dev/build-preview.py，然後用瀏覽器打開 dev/preview.html

import os

dev_folder = os.path.dirname(os.path.abspath(__file__))
src_folder = os.path.join(dev_folder, "..", "src")


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


index_html = read(os.path.join(src_folder, "Index.html"))
fake = read(os.path.join(dev_folder, "fake-apps-script.js"))
code = read(os.path.join(src_folder, "Code.gs"))

inject = "<script>\n" + fake + "\n</script>\n<script>\n" + code + "\n</script>\n"
preview = index_html.replace("<head>", "<head>\n" + inject, 1)

output = os.path.join(dev_folder, "preview.html")
with open(output, "w", encoding="utf-8") as f:
    f.write(preview)

print("已產生 " + output)
