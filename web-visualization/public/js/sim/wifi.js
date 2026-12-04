"use strict";
import {settings} from "./settings.js";
const clamp = (val, min, max) => (val < min ? min : val > max ? max : val);

function normalizeCoordinate(x, y, rssi, linrssi) {
    const ny = y * settings.pixelsPerMeter + settings.originY
    const nx = x * settings.pixelsPerMeter + settings.originX

    return {
        x: settings.invertX ? settings.mapSize - nx : nx,
        y: settings.invertY ? settings.mapSize - ny : ny,
        value: clamp(10, linrssi, 100),
        rssi,
    }
}

function linearizeRSSI(rssi) {
    // 100 / (1 + e ^ (k * rssi - rssi_midpoint)
    const decay = 0.2
    const midpoint = -60
    return 100 / (1 + Math.E ** (-decay * (rssi - midpoint)))
}

export const Wifi = {
    getDataByFilter(filterValue = 'ALL') {
        this.currentFilter = filterValue;
        let heatPoints = [];
        
        if (filterValue === 'ALL') {
            // Select strongest RSSI per scan point.
            const bestByPoint = new Map();

            for (const row of this.readings) {
                const pid = row[this.indices.point_id];
                const rssi = row[this.indices.rssi_mean];

                const existing = bestByPoint.get(pid);

                if (!existing || rssi > existing.rssi) {
                    bestByPoint.set(pid, {
                        x: row[this.indices.x],
                        y: row[this.indices.y],
                        rssi
                    });
                }
            }

            for (const p of bestByPoint.values()) {
                const linrssi = linearizeRSSI(p.rssi)
                const pt = normalizeCoordinate(
                    p.x,
                    p.y,
                    p.rssi,
                    linrssi
                )
                heatPoints.push(pt)
            }

        } else {
            // Filter by SSID or BSSID.
            const filtered = this.readings.filter(row => {
                if (filterValue.startsWith('bssid:')) {
                    return row[this.indices.bssid] === filterValue.slice(6);
                }

                if (filterValue.startsWith('ssid:')) {
                    return (row[this.indices.ssid]) ===
                        filterValue.slice(5);
                }

                return row[this.indices.bssid] === filterValue ||
                    row[this.indices.ssid] === filterValue;
            });

            heatPoints = filtered.map(row => {
                const px = row[this.indices.x]
                const py = row[this.indices.y]
                const rssi = row[this.indices.rssi_mean]
                const linrssi = linearizeRSSI(rssi)
                const pt = normalizeCoordinate(
                    px,
                    py,
                    rssi,
                    linrssi,
                );
                return pt
            });
        }
        
        return heatPoints;
    },

    async init(select) {
        const wifiJson= await fetch('data/readings')
        const wifiData = await wifiJson.json()
        this.indices = wifiData.indexMap
        this.readings = wifiData.data

        const ssidGroup = document.createElement('optgroup');
        ssidGroup.label = 'By SSID Network';

        const bssidBands = new Map()       // bssid -> band
        const uniqueSsids = new Map();     // ssid -> { rssiSum, count }
        const groupedBssids = new Map();   // ssid -> [ bssid ]
        const ungroupedBssids = new Set();     // bssid

        for (const row of this.readings) {
            const ssid = row[this.indices.ssid];
            const rssi = Number(row[this.indices.rssi_mean]);
            const bssid = row[this.indices.bssid];
            const band = row[this.indices.band];

            if (!bssidBands.has(bssid)) {
                bssidBands.set(bssid, band);
            }

            if (ssid) {
                if (!uniqueSsids.has(ssid)) {
                    uniqueSsids.set(ssid, {rssiSum: rssi, count: 1});
                } else {
                    const group = uniqueSsids.get(ssid)
                    group.count++
                    group.rssiSum += rssi
                }

                if (groupedBssids.has(ssid)) {
                    groupedBssids.get(ssid).add(bssid);
                } else {
                    groupedBssids.set(ssid, new Set([bssid]))
                }
            } else {
                ungroupedBssids.add(bssid)
            }
        }

        [...uniqueSsids.entries()]
            .map(([ssid, {rssiSum, count}]) => ({ssid, score: rssiSum/count}))
            .sort((a,b) => {
                const score = Math.sign(b.score - a.score)
                const quantity = Math.sign(groupedBssids.get(b.ssid).size - groupedBssids.get(a.ssid).size)

                return score * 2 + quantity
                // quantity more important than score
            })
            .forEach(({ssid}) => {
                ssidGroup.appendChild(new Option(ssid, `ssid:${ssid}`));
            });

        const bssidGroupUngrouped = document.createElement('optgroup');
        bssidGroupUngrouped.label = 'No Network';
        select.append(ssidGroup);


        [...groupedBssids.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .forEach(([ssid, network]) => {
                const group = document.createElement("optgroup");
                group.label = `'${ssid}' Network`
                network.forEach((bssid) => {
                    group.appendChild(
                        new Option(`${bssid} (${bssidBands.get(bssid)}GHz)`, `bssid:${bssid}`)
                    );
                })
                select.appendChild(group);
            });


        ungroupedBssids
            .forEach((bssid) => {
                bssidGroupUngrouped.appendChild(
                    new Option(`${bssid} (${bssidBands.get(bssid)}GHz)`, `bssid:${bssid}`)
                );
            });

        select.append(bssidGroupUngrouped)
    }
};
