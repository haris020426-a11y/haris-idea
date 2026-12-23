@echo off
cd /d "%~dp0"
set "NODE=%ProgramFiles%\nodejs\node.exe"
if not exist "%NODE%" set "NODE=node"
start "" http://localhost:4321
"%NODE%" --env-file-if-exists=.env server.js
pause
