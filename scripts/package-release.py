"""Bundle the selected working-tree deliverables and the tested local production build."""
import argparse
import json
from pathlib import Path
import subprocess
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument("dist", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
if not (args.dist / "index.html").is_file():
    parser.error("Build directory does not contain index.html")

folders = [
    Path(p) for p in ("src", "public", "scripts", "tests", "V4规范包", "acceptance-tests",
                       "acceptance-reports", "acceptance-evidence", "delivery-evidence")
]
root_files = [
    Path(p) for p in ("AGENTS.md", "DEVELOPMENT_PLAN.md", "DEVELOPMENT_PROGRESS.md",
                       "REQUIREMENTS_TRACEABILITY.md", "DESIGN_DECISIONS.md", "KNOWN_ISSUES.md",
                       "UI_ASSET_MANIFEST.md", "UI_MISSING_ASSETS.md", "UI_VISUAL_REVIEW.md",
                       "BALANCE_REPORT.md", "TEST_REPORT.md", "DELIVERY_REPORT.md",
                       "package.json", "package-lock.json", "tsconfig.json", "vite.config.ts",
                       "index.html", "DEPLOYMENT.md")
]
excluded_names = {".git", "node_modules", "__pycache__", ".env", ".npmrc", ".DS_Store"}
excluded_suffixes = {".pem", ".key", ".p12", ".zip", ".tar", ".gz"}
files = {
    p for folder in folders for p in folder.rglob("*")
    if p.is_file() and not p.is_symlink()
    and not any(part in excluded_names or part.startswith(".env.") for part in p.parts)
    and p.suffix.lower() not in excluded_suffixes
    and not (p.parts[0] == "delivery-evidence" and len(p.parts) > 2 and p.parts[1] != "package")
}
files.update(root_files)
revision = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
args.output.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(args.output, "w", zipfile.ZIP_DEFLATED, compresslevel=5) as bundle:
    for file in sorted(files):
        bundle.write(file, file.as_posix())
    for file in sorted(args.dist.rglob("*")):
        if file.is_file() and not file.is_symlink():
            bundle.write(file, (Path("dist") / file.relative_to(args.dist)).as_posix())
    bundle.writestr("BUILD_INFO.json", json.dumps({"gitHead": revision, "containsExistingWorkingTreeChanges": True,
        "status": "development snapshot; see DELIVERY_REPORT.md"}, indent=2))
with zipfile.ZipFile(args.output) as bundle:
    assert bundle.testzip() is None
    print(f"{args.output}: {len(bundle.namelist())} files, revision {revision}")
