"use strict";

import {
    Application,
    Assets,
    BlurFilter,
    CanvasTextMetrics,
    Container,
    Graphics,
    Sprite,
    Text,
    TextStyle,
    Texture,
} from 'https://cdn.jsdelivr.net/npm/pixi.js@8.23.0/dist/pixi.min.mjs';
// local mirror: "/js/lib/pixi.min.mjs"

import {InputController} from "./controls.js";
import {settings, movement} from "./settings.js";
import {Wifi} from "./wifi.js";

const frame = document.getElementById('sim_frame');
const erorrBanner = document.getElementById('sim_error');
const overlay = document.getElementById('sim_overlay');
const viewport = document.getElementById('sim_wrapper');

const {PI, E, sin, cos, floor, max, min} = Math
const clamp = (val, min, max) => (val < min ? min : val > max ? max : val);
const normclamp = (val) => (val < 0 ? 0 : val > 1 ? 1 : val);

window.Camera = {
    x: 0,
    y: 0,
    rotation: 0,
    last_rotation: 0,
    scale: 1
}

let mapCanvas = null
let app = null
let sceneContainer = null
let textContainer = null
let heatmap = null
let heatmapTexture = null

/* GLOBAL UI HOOKS */
// NEVER to be called from within module

window.take_snapshot = async function() {
    try {
        await app.renderer.extract.download({
            target: app.stage,
            filename: 'widar.png'
        });
    } catch (e) {
        console.error(e);
    }
}

window.set_label_mode = function(mode) {
    if (mode === 'hide') {
        textContainer.visible = false;
    } else {
        textContainer.visible = true;
        settings.labelsUseRssi = (mode === 'rssi')
        applyHeatmapFilter(Wifi.currentFilter)
    }
    render()
}

window.reset_position = function() {
    reset()
    window.sim_set_rotation_controls(0)
}

window.set_rotation = function(angle) {
    Camera.rotation = angle;
    update_rotation(true)
    render();
}

window.set_fullscreen = async function(fullscreen, alreadyRequested) {
    if (fullscreen) {
        viewport.style.width = '100%';
        viewport.style.height = '100%';
        if (!alreadyRequested) {
            await frame.requestFullscreen()
        }
    } else {
        viewport.style.width = settings.smallscreenWidth + 'px'
        viewport.style.height = settings.smallscreenHeight + 'px'
        if (!alreadyRequested) {
            await document.exitFullscreen()
        }
    }

    // See init
}

/* INITIALIZERS */

async function init() {
    const try_load = async(fn, err_message)=> {
        try {
            await fn();
        } catch (err) {
            errorDisplay(err.message);
            throw err;
        }
    }

    viewport.style.width = settings.smallscreenWidth+'px'
    viewport.style.height = settings.smallscreenHeight+'px'

    const start = Date.now()
    await try_load(data_init, "error preparing widar data")
    await try_load(graphics_init, "error initializing graphics")
    await try_load(events_init, "error attaching to dom")
    const end = Date.now()

    console.log(`[%cWIDAR%c] initialized in ${end - start}ms`,'color:green;','color:unset;')

    applyHeatmapFilter()
}

async function data_init() {

    const select = document.getElementById('sim_wifi_selector');

    await Wifi.init(select);
    select.addEventListener('change', e => applyHeatmapFilter(e.target.value));

}

function events_init() {
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;

    overlay.addEventListener('mousedown', e => {
        if (e.button !== 0 || window.rotatorDragging) return;
        isDragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        mapCanvas.style.cursor = 'grabbing';
    });

    document.addEventListener('keydown', e => {
        if ('r' === InputController.register(e.key, true)) {
            reset(true);
            inputCallback()
        }
    })


    document.addEventListener('keyup', e => {
        if (InputController.register(e.key, false)) {
            e.preventDefault();
        }
    })

    window.addEventListener('mousemove', e => {
        if (!isDragging || window.rotatorDragging) return;
        Camera.x += e.clientX - lastX;
        Camera.y += e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        render();
    });

    window.addEventListener('mouseup', () => {
        if (!isDragging || window.rotatorDragging) return;
        isDragging = false;
        mapCanvas.style.cursor = 'grab';
    });

    overlay.addEventListener('wheel', e => {
        if (window.rotatorDragging) return;
        e.preventDefault();

        const rect = mapCanvas.getBoundingClientRect();
        // Use app.screen dimensions so coordinates match Pixi's logical pixel space
        const mouseX = (e.clientX - rect.left) * (app.screen.width / rect.width);
        const mouseY = (e.clientY - rect.top) * (app.screen.height / rect.height);

        // Offset mouse coordinates to match camera's origin at the screen center
        const relMouseX = mouseX - app.screen.width / 2;
        const relMouseY = mouseY - app.screen.height / 2;

        const zoomFactor = e.deltaY < 0
            ? movement.zoomSensitivity
            : 1 / movement.zoomSensitivity;
        const newScale = clamp(movement.zoomMin, Camera.scale * zoomFactor, movement.zoomMax);
        const ratio = newScale / Camera.scale;

        Camera.x = relMouseX - (relMouseX - Camera.x) * ratio;
        Camera.y = relMouseY - (relMouseY - Camera.y) * ratio;
        Camera.scale = newScale;

        render();
    }, { passive: false });

    document.addEventListener('visibilitychange', () => InputController.clear())
    InputController.clear()
    InputController.attach({
        app,
        camera:Camera,
        trigger: null, /* TODO: animated APs */
        onchange: () => {
            update_rotation()
            window.sim_set_rotation_controls((Camera.rotation * 180 / PI) % 360)
            render();
        }
    })
}

async function graphics_init() {
    if (!window.h337) {
        throw new Error("heatmap.js 2.0 API (h337) not detected");
    }

    app = new Application();

    await app.init({
        resizeTo: viewport,
        backgroundColor: settings.background,
        antialias: true,
    });

    viewport.appendChild(app.canvas);

    mapCanvas = app.canvas

    // 2. Load the static 2048x2048 background image onto the GPU

    const bgTexture = await Assets.load('./map.png')
    const bgSprite = new Sprite(bgTexture);

    if (settings.mapBlurEnabled) {
        const blurFilter = new BlurFilter({
            strength: settings.mapBlurStrength,
            quality: settings.mapBlurPasses,
        });

        bgSprite.filters = [blurFilter];

    }

    // 3. Create an offscreen heatmap.js v2 instance (never added to the DOM)
    const offscreenDiv = document.createElement('div');

    offscreenDiv.classList.add('offscreen-heatmap');
    offscreenDiv.style.width = settings.mapSize+'px'
    offscreenDiv.style.height = settings.mapSize+'px'


    document.body.prepend(offscreenDiv);

    heatmap = h337.create({
        container: offscreenDiv,
        width: settings.mapSize,   // Required since offscreenDiv is detached (offsetWidth === 0)
        height: settings.mapSize,
        blur: settings.heatBlur,
        maxOpacity: settings.maxOpacity,
        defaultRadius: settings.heatmapRadius,
    });

    offscreenDiv.remove()

    // Grab the internal canvas created by heatmap.js and wrap it as a GPU texture
    const heatmapCanvas = offscreenDiv.querySelector('canvas');

    heatmapCanvas.width = settings.mapSize
    heatmapCanvas.height = settings.mapSize

    heatmapTexture = Texture.from(heatmapCanvas);
    const heatmapSprite = new Sprite(heatmapTexture);

    // 4. Group both layers into one transformable GPU container
    sceneContainer = new Container();
    textContainer = new Container();
    sceneContainer.addChild(bgSprite, heatmapSprite, textContainer);

    const basicText = new Text({
        text: 'WIDAR ® 2026',
        style: {
            fontFamily: 'Arial',
            fontSize: 24,
            fill: '#ffffff',
        },
    });

    // 3. Position and add to stage
    basicText.x = 10;
    sceneContainer.addChild(basicText);

    // Center the pivot so scaling and rotation happen around the middle of the 2048x2048 image
    sceneContainer.pivot.set(settings.mapSize / 2, settings.mapSize / 2);
    sceneContainer.position.set(app.screen.width / 2, app.screen.height / 2);

    app.stage.addChild(sceneContainer);

    // 1. Initialize PixiJS (single DOM canvas, GPU-accelerated via WebGPU/WebGL)

    viewport.style.background = settings.background;
}

function errorDisplay(message) {
    console.error(message);
    erorrBanner.textContent = message;
    erorrBanner.classList.remove('hidden');
}

/* RENDERING */

function reset() {
    textContainer.children.forEach(child => child.rotation = 0)

    Camera.rotation = 0
    const fitScale = min(
        mapCanvas.width / mapCanvas.width,
        mapCanvas.height / mapCanvas.height
    );
    Camera.scale = fitScale;
    Camera.x = (mapCanvas.width - mapCanvas.width * fitScale) / 2;
    Camera.y = (mapCanvas.height - mapCanvas.height * fitScale) / 2;

    render();
};


function update_rotation() {
    const deltaAngle =   Camera.rotation - Camera.last_rotation;

    const dx = Camera.x;
    const dy = Camera.y;
    const deltaCosAngle = cos(deltaAngle);
    const deltaSinAngle = sin(deltaAngle);
    Camera.x = (dx * deltaCosAngle - dy * deltaSinAngle);
    Camera.y = (dx * deltaSinAngle + dy * deltaCosAngle);

    if (textContainer.visible) {
        const camCosAngle = cos(-Camera.rotation);
        const camSinAngle = sin(-Camera.rotation);

        textContainer.children.forEach(container => {
            container.rotation = -Camera.rotation;
            container.x = container.ox + camSinAngle * container.radius;
            container.y = container.oy - camCosAngle * container.radius;
        });
    }

    Camera.last_rotation = Camera.rotation
};


function render() {
    // Keeps (0, 0) centered in the viewport while pivoting around the middle of the 2048x2048 image
    sceneContainer.scale.set(Camera.scale);
    sceneContainer.rotation = Camera.rotation;
    sceneContainer.position.set(
        app.screen.width / 2 + Camera.x,
        app.screen.height / 2 + Camera.y
    );
}

// value is linrssi
function addStrengthLabel({value, rssi, x, y}) {
    if (!settings.showLabels) return


    const text = (settings.labelsUseRssi ? rssi : value).toFixed(1)
    const color =  getStrengthColor(value)


    const label = new Text({
        text: text,
        style: new TextStyle(settings.strengthLabelStyles),
        roundPixels: true
    })

    label.style.fill = color
    label.resolution = 3;

    const metrics = CanvasTextMetrics.measureText(text, label.style)

    const container = new Container();


    container.radius = metrics.height + settings.textRadius;
    container.x = x;
    container.y = y - container.radius;
    container.ox = x;
    container.oy = y;
    // orbit (ox,oy) with radius r in (x,y)

    const padding = 10

    if (Camera.rotation) {
        container.rotation = -Camera.rotation;
    }

    container.pivot.set(metrics.width / 2, metrics.height / 2)

    const graphics = new Graphics()
        .roundRect(-padding / 2,  0, metrics.width + padding, metrics.height)
        .fill({ color: 0x000000, alpha: 0.7 })
        .stroke({ width: 2, color: '#7d00e8' })
        .moveTo(metrics.width / 2, metrics.height)
        .lineTo(metrics.width / 2, container.radius - settings.heatmapRadius / 2)
        .stroke({ width: 2, color: '#7d00e8', alpha: 0.6 });

    container.addChild(graphics, label)
    textContainer.addChild(container)
}

function getStrengthColor(linrssi, gradient = settings.strengthGradient) {
    // Clamp percentage between 0 and 100
    const linrssiNorm = normclamp(linrssi / 100)
    // Handle edge cases
    if (linrssiNorm == 0) return gradient[0].value;
    if (linrssiNorm == 1) return gradient[gradient.length - 1].value;

    const value = linrssiNorm * gradient.length
    const index = floor(value);
    const intermediate = value - index; // point between colors

    const c1 = gradient[index]
    const c2 = gradient[min(gradient.length - 1, index + 1)]

    const r = floor(c1.r + (c2.r - c1.r) * intermediate);
    const g = floor(c1.g + (c2.g - c1.g) * intermediate);
    const b = floor(c1.b + (c2.b - c1.b) * intermediate);

    return (r << 16) | (g << 8) | b
}

function applyHeatmapFilter(filterValue = 'ALL') {
    const data = Wifi.getDataByFilter(filterValue)

    heatmap.setData({
        max: 100,
        min: 0,
        data,
    });

    // Push the updated offscreen canvas pixels to the existing GPU texture
    heatmapTexture.source.update();

    textContainer.removeChildren();
    data.forEach(addStrengthLabel);

    console.log(`applied heatmap ${filterValue}`);
}

function pixiMixins() {
    app.originalResize = app.resize // required: 'this' is app
    app.resize = ()=> {
        app.originalResize(); // blocking call
        // apply adjustments after pixi frame resizes
        render()
        console.log('resized')
        reset(true)
    }
}



// Let's get this party started!
init().then(pixiMixins);

