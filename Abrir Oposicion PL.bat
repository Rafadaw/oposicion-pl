@echo off
rem Abre Oposicion PL en el navegador sin mostrar ventanas negras
cd /d "%~dp0"
start "" pythonw servidor.py
