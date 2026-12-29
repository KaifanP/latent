@echo off
call "%~dp0scripts\install-and-start.cmd" %*
set "LATENT_EXIT=%ERRORLEVEL%"
pause
exit /b %LATENT_EXIT%
