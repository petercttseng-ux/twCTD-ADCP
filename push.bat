@echo off
cd /d "%~dp0"
echo.
echo Pushing to https://github.com/petercttseng-ux/twCTD-ADCP.git ...
echo.
git push -u origin main
if errorlevel 1 goto fail
echo.
echo ===== PUSH OK =====
echo Next: GitHub -^> Settings -^> Pages -^> Source = Branch main, folder /docs
echo URL : https://petercttseng-ux.github.io/twCTD-ADCP/
echo.
pause
exit /b 0
:fail
echo.
echo ===== PUSH FAILED =====
echo Check: repo petercttseng-ux/twCTD-ADCP exists and is empty,
echo        and Git Credential Manager is signed in to GitHub.
echo.
git remote -v
git log --oneline -1
echo.
pause
exit /b 1
