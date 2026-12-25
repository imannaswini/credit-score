"""AVENOR Backend Launcher.

Place this file directly inside D:\\credit-score\\backend and double-click it.
It uses the project's .venv, offers to create it if missing, and asks before
installing requirements. It never prints .env values or credentials.
"""
from __future__ import annotations
import os
import subprocess
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent
VENV_DIR = BACKEND_DIR / ".venv"
REQUIREMENTS = BACKEND_DIR / "requirements.txt"
HOST, PORT = "127.0.0.1", "8000"


def pause(message="\nPress Enter to close this window..."):
    try:
        input(message)
    except EOFError:
        pass


def confirm(message):
    while True:
        answer = input(f"{message} [y/N]: ").strip().lower()
        if answer in {"y", "yes"}:
            return True
        if answer in {"", "n", "no"}:
            return False
        print("Please enter y or n.")


def run_step(command, description):
    print(f"\n{description}\n{'-' * len(description)}")
    try:
        return subprocess.run(command, cwd=BACKEND_DIR, check=False).returncode == 0
    except OSError as exc:
        print(f"Could not run this step: {exc}")
        return False


def main():
    print("=" * 56)
    print("             AVENOR BACKEND RUNNING")
    print("=" * 56)
    print(f"Backend folder: {BACKEND_DIR}")

    if not (BACKEND_DIR / "app" / "main.py").is_file():
        print("\nERROR: app/main.py not found. Place this file directly in the backend folder.")
        pause()
        return 1
    if not REQUIREMENTS.is_file():
        print("\nERROR: backend/requirements.txt not found.")
        pause()
        return 1

    venv_python = (VENV_DIR / "Scripts" / "python.exe") if os.name == "nt" else (VENV_DIR / "bin" / "python")
    if not venv_python.is_file():
        print("\nThe backend .venv was not found.")
        if not confirm("Create the virtual environment now?"):
            print("Cancelled. No changes made.")
            pause()
            return 1
        if not run_step([sys.executable, "-m", "venv", str(VENV_DIR)], "Creating .venv"):
            print("\nERROR: Could not create .venv.")
            pause()
            return 1

    # Verify the key runtime dependencies; if missing, ask before installing requirements.
    check = subprocess.run(
        [str(venv_python), "-c", "import fastapi, uvicorn, pydantic_settings"],
        cwd=BACKEND_DIR, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False,
    )
    if check.returncode != 0:
        print("\nRequired backend packages appear to be missing from .venv.")
        if not confirm("Install/update packages from backend/requirements.txt?"):
            print("Cancelled. No packages installed.")
            pause()
            return 1
        if not run_step(
            [str(venv_python), "-m", "pip", "install", "-r", str(REQUIREMENTS)],
            "Installing backend requirements",
        ):
            print("\nERROR: Dependency installation failed.")
            pause()
            return 1

    print("\nStarting AVENOR backend...")
    print(f"API:    http://{HOST}:{PORT}")
    print(f"Docs:   http://{HOST}:{PORT}/docs")
    print(f"Health: http://{HOST}:{PORT}/api/health")
    print("Keep this window open. Press Ctrl+C here to stop the server.\n")
    command = [str(venv_python), "-m", "uvicorn", "app.main:app", "--reload", "--host", HOST, "--port", PORT]
    try:
        return subprocess.call(command, cwd=BACKEND_DIR)
    except KeyboardInterrupt:
        print("\nAVENOR backend stopped.")
        return 0
    except OSError as exc:
        print(f"\nERROR: Could not start Uvicorn: {exc}")
        pause()
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
