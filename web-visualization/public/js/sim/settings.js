export const movement = {
    speed: 4,
    speedMultiplier: 2.5,
    rotateSpeed: Math.PI / 70,
    zoomSensitivity: .94,
    zoomMax: 10,
    zoomMin: 0.1,
}

const separateColorChannels =(c)=> (
    {
        r: (c & 0xFF0000) >> 16,
        g: (c & 0xFF00) >> 8,
        b: (c & 0xFF),
        value: c
    }
)

export const settings = {
    maxOpacity: .65,
    showLabels: true,
    labelsUseRssi: false,
    mapSize: 2048,
    originX: 1024,           // center point of SLAM map
    originY: 1024,           // points are relative to center
    pixelsPerMeter: 40,      // from SLAM scan
    invertY: true,           // SLAM inverts y-axis
    invertX: false,
    textRadius: 55,
    heatmapRadius: 40,
    smallscreenWidth:800,
    smallscreenHeight:600,
    strengthGradient: [
        0xFF0000, // Very bad - Red
        0xFFA500, // Weak - Orange
        0xFFFF00, // Fair - Yellow
        0x71E114, // lime - okish
        0x049804, // Excellent - Green
    ].map(separateColorChannels),
    mapBlurEnabled: true,
    mapBlurPasses: 3,
    mapBlurStrength: .5,
    heatBlur: 0.6,           // blur of heatmap
    background: '#7A7A7A',   // background of texture
    strengthLabelStyles: {
        fontFamily: 'arial',
        fontWeight: 'bold',
        fontSize: 20,
        wordWrap: false,
        fill: '#f87171'
    },
}

