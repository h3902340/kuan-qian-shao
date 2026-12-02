"""Package the application for double-click, offline use at the judging table."""

import argparse
import base64
from pathlib import Path
import subprocess


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--esbuild", default="esbuild", help="path to the esbuild executable")
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    js = subprocess.check_output(
        [args.esbuild, "app.mjs", "--bundle", "--format=iife", "--charset=utf8", "--log-level=warning"],
        cwd=root, text=True,
    )
    icon = base64.b64encode((root / "brand.svg").read_bytes()).decode("ascii")
    html = (root / "index.html").read_text(encoding="utf-8")
    css = (root / "styles.css").read_text(encoding="utf-8")
    assets = {
        '"brand.svg"': f'"data:image/svg+xml;base64,{icon}"',
        '<link rel="stylesheet" href="styles.css">': f"<style>\n{css}\n</style>",
        '<script type="module" src="app.mjs"></script>':
            "<script>\n" + js.replace("</script", r"<\/script") + "\n</script>",
    }
    for needle, replacement in assets.items():
        if needle not in html:
            raise ValueError(f"Missing expected asset in index.html: {needle}")
        html = html.replace(needle, replacement)
    target = root / "submission" / "offline-demo.html"
    target.parent.mkdir(exist_ok=True)
    target.write_text(html, encoding="utf-8")
    print(target)


if __name__ == "__main__":
    main()
