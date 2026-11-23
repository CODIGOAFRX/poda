# Doble clic para abrir Poda sin consola (los .pyw los abre pythonw.exe).
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from poda.__main__ import main  # noqa: E402

main(sys.argv[1:])
