@echo off
title WIDAR initalizer
set "DATA_DIR=..\data"

if not exist "%DATA_DIR%" (
    mkdir "%DATA_DIR%"
)

if exist "%DATA_DIR%\*" (
    echo server data already exists, delete it to initalize a new instance
    exit /b 1
)

echo {"sid":0,"scans":[]} > "%DATA_DIR%\meta.json"

echo Server data initialized successfully.
