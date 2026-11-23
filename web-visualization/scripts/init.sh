
#!/bin/bash

DATA_DIR="../data"

if [ ! -d "$DATA_DIR" ]; then
    mkdir -p "$DATA_DIR"
fi

if [ -n "$(ls -A "$DATA_DIR" 2>/dev/null)" ]; then
    echo "server data already exists, delete it to initalize a new instance"
    exit 1
fi

echo '{"sid":0,"scans":[]}' > "$DATA_DIR/meta.json"

echo "Server data initialized successfully."
