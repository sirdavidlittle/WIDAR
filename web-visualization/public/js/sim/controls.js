"use strict";

// control WiDAR map with keyboard
import {movement} from "./settings.js";
const clamp = (val, min, max) => (val < min ? min : val > max ? max : val);

export const InputController = {
    get speedMultiplier() {
        return 1 + this.boosted * movement.speedMultiplier
    },

    UP:         (1),
    DOWN:       (1<<1),
    LEFT:       (1<<2),
    RIGHT:      (1<<3),
    ZOOMIN:     (1<<4),
    ZOOMOUT:    (1<<5),
    TURNLEFT:   (1<<6),
    TURNRIGHT:  (1<<7),

    controls:   0,
    boosted:    false,
    attached:   false,


    update(delta) {
        const ndelta = delta.deltaTime * 0.75
        const boost = this.speedMultiplier * ndelta
        const speed = movement.speed * boost * ndelta
        const rotationSpeed = movement.rotateSpeed * boost * ndelta
        const ctrl = this.controls
        const up   =     (ctrl & this.UP) ? 1 : 0
        const down =     (ctrl & this.DOWN) ? -1 : 0
        const left =     (ctrl & this.LEFT) ? 1 : 0
        const right=     (ctrl & this.RIGHT) ? -1 : 0
        const zoomin=    (ctrl & this.ZOOMIN) ? 1 : 0
        const zoomout=   (ctrl & this.ZOOMOUT) ? -1 : 0
        const turnleft = (ctrl & this.TURNLEFT) ? 1 : 0
        const turnright= (ctrl & this.TURNRIGHT) ? -1 : 0
        const zoomDirection = (zoomin + zoomout)
        this.camera.x += (left + right) * speed;
        this.camera.y += (up + down) * speed;
        this.camera.rotation = this.camera.rotation + (turnleft + turnright) * rotationSpeed;

        if (zoomDirection) {
            this.camera.scale *= zoomDirection > 0 ? 1 / movement.zoomSensitivity : movement.zoomSensitivity
            this.camera.scale = clamp(movement.zoomMin, this.camera.scale, movement.zoomMax);
        }
    },


    get active() {
        return this.controls > 0 || this.trigger.value;
    },

    attach({app, onchange, camera, trigger=null}) {
        if (this.attached) return;

        this.trigger = trigger || {value : false}
        this.camera = camera
        this.attached = true

        app.ticker.add((delta) => {
            if (this.active) {   // is anything happening?
                onchange(delta);
                this.update(delta);   // changes camera (position of map)
            }
        })
    },

    clear() {
        this.controls = 0;
        this.boosted = false;
    },
    
    getControlCode(key) {
        switch (key) {
            case 'z': return this.ZOOMIN;
            case 'x': return this.ZOOMOUT;
            case 'w': case 'arrowup': return this.UP;
            case 's': case 'arrowdown': return this.DOWN;
            case 'a': case 'arrowleft': return this.LEFT;
            case 'd': case 'arrowright': return this.RIGHT;
            case 'q': return this.TURNLEFT;
            case 'e': return this.TURNRIGHT;
            default: return 0;
        }
    },

    register(key, val) {
        key = key.toLowerCase();

        if (key === 'shift') {
            this.boosted = val;
            return true;
        }
        if (key === 'r') {
            return 'r';
        }

        const code = this.getControlCode(key)
        if (code > 0) {
            if (val) {
                this.controls |= code;
            } else {
                this.controls &= ~code;
            }
        }
    }
}



