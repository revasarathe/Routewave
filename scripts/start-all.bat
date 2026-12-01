@echo off
echo Launching RouteWave Backend and Frontend...
start "RouteWave Backend" cmd /k "%~dp0start-backend.bat"
start "RouteWave Frontend" cmd /k "%~dp0start-frontend.bat"
echo Both servers are starting in separate windows.
echo Open http://localhost:5173 in your browser once ready.
