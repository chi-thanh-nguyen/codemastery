#!/usr/bin/env python3
"""Compatibility entrypoint; shared implementation lives in sample-data/tooling."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from tooling.runtime import *  # Preserve the existing verifier/test imports.

if __name__ == "__main__":
    sys.exit(cli())
