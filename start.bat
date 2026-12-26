@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

rem ============================================================
rem  Blog V2 - One-click start (production mode)
rem  Usage:  double-click this file, or run:  start.bat [port]
rem ============================================================

set "PGDIR=C:\Users\18886\postgres"
set "PGDATA=C:\Users\18886\pgdata"
set "PGLOG=C:\Users\18886\pgdata\server.log"
set "APP=%~dp0"
set "PORT=%~1"
if "%PORT%"=="" set "PORT=3005"

echo.
echo ============================================================
echo   Blog V2 startup   port=%PORT%
echo ============================================================
echo.

rem ---------- 1. PostgreSQL ----------
echo [1/6] Checking PostgreSQL ...
"%PGDIR%\bin\pg_isready.exe" -h localhost -p 5432 >nul 2>&1
if errorlevel 1 (
    echo       not running - starting it ...
    "%PGDIR%\bin\pg_ctl.exe" -D "%PGDATA%" -l "%PGLOG%" -o "-p 5432 -c listen_addresses=localhost" start
    if errorlevel 1 (
        echo       [FAIL] PostgreSQL failed to start. Check: %PGLOG%
        pause
        exit /b 1
    )
    timeout /t 4 >nul
) else (
    echo       already running
)

rem ---------- 2. wait until DB accepts connections ----------
echo [2/6] Waiting for database ...
set "DBREADY=0"
for /l %%i in (1,1,20) do (
    "%PGDIR%\bin\pg_isready.exe" -h localhost -p 5432 >nul 2>&1
    if !errorlevel! == 0 (
        set "DBREADY=1"
        goto :dbok
    )
    timeout /t 1 >nul
)
:dbok
if "%DBREADY%"=="0" (
    echo       [FAIL] Database not reachable after 20s
    pause
    exit /b 1
)
echo       ready

rem ---------- 3. dependencies (locked versions) ----------
echo [3/6] Checking dependencies ...
cd /d "%APP%"
if not exist "node_modules\.bin\next.cmd" (
    echo       node_modules missing - installing from package-lock.json ...
    echo       (this pins next to the tested version, unlike npx)
    call npm ci --no-audit --no-fund
    if errorlevel 1 (
        echo       [FAIL] npm ci failed. Check network / npm registry.
        pause
        exit /b 1
    )
) else (
    echo       dependencies ready
)

rem ---------- 4. env config ----------
echo [4/6] Checking .env config ...
node "scripts\init-env.mjs"
if errorlevel 1 (
    echo       [FAIL] Could not initialize .env
    pause
    exit /b 1
)

rem ---------- 5. build if needed ----------
echo [5/6] Checking build output ...
if not exist ".next\BUILD_ID" (
    echo       no build found - building now, this takes 2-5 minutes ...
    call "node_modules\.bin\next.cmd" build --webpack
    if errorlevel 1 (
        echo       [FAIL] Build failed
        pause
        exit /b 1
    )
) else (
    echo       build exists
)

rem ---------- 6. start Next.js ----------
echo [6/6] Starting Next.js on port %PORT% ...
start "BlogV2-Server" cmd /c "cd /d %APP% && node_modules\.bin\next.cmd start -p %PORT%"
timeout /t 8 >nul

echo.
echo ============================================================
echo   Started.  Open  http://localhost:%PORT%
echo   Admin   :  http://localhost:%PORT%/login
echo   Account :  test@test.com  /  admin12345
echo.
echo   Keep the "BlogV2-Server" window open - closing it stops
echo   the site. To stop everything, run stop.bat
echo ============================================================
echo.
start http://localhost:%PORT%
timeout /t 5 >nul
exit /b 0
