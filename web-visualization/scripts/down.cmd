@echo off
title WIDAR maintenance
http-server -p 80 -c 10000 -s -d false ../maintenance
