import {
    FilesetResolver,
    HandLandmarker,
    DrawingUtils
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs";

// ========================================
// ELEMENTOS
// ========================================

const video = document.getElementById("camaraCocina");
const estadoCamara = document.getElementById("estadoCamara");
const gestoDetectado = document.getElementById("gestoDetectado");

const btnIniciar = document.getElementById("btnIniciarCamara");
const btnDetener = document.getElementById("btnDetenerCamara");

const canvas = document.getElementById("canvasMano");
const contextoCanvas = canvas.getContext("2d");

let drawingUtils = null;

// ========================================
// CONFIGURACIÓN
// ========================================

const URL_WASM =
    "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm";

const URL_MODELO =
    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

let detector = null;
let flujoCamara = null;
let animacion = null;

let ultimoTiempoVideo = -1;
let gestoActual = null;
let inicioGesto = 0;
let ultimoGestoEmitido = null;

const TIEMPO_ESTABILIDAD = 650;

// ========================================
// INICIALIZAR MEDIAPIPE
// ========================================

async function inicializarDetector() {
    if (detector) return;

    estadoCamara.textContent = "Cargando IA...";

    const vision = await FilesetResolver.forVisionTasks(URL_WASM);

    detector = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath: URL_MODELO,
            delegate: "GPU"
        },
        runningMode: "VIDEO",
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.6
    });

    drawingUtils = new DrawingUtils(contextoCanvas);

    console.log("MediaPipe Hand Landmarker cargado.");
}

// ========================================
// CLASIFICACIÓN DE GESTOS
// ========================================

function dedoExtendido(puntos, punta, articulacion) {
    return puntos[punta].y < puntos[articulacion].y;
}

function distancia(p1, p2) {
    return Math.hypot(
        p1.x - p2.x,
        p1.y - p2.y
    );
}

function reconocerGesto(puntos) {
    const indice = dedoExtendido(puntos, 8, 6);
    const medio = dedoExtendido(puntos, 12, 10);
    const anular = dedoExtendido(puntos, 16, 14);
    const menique = dedoExtendido(puntos, 20, 18);

    const distanciaPulgarIndice = distancia(
        puntos[4],
        puntos[8]
    );

    // Gesto OK
    if (
        distanciaPulgarIndice < 0.07 &&
        medio && anular && menique
    ) {
        return {
            nombre: "Gesto OK",
            accion: "ok"
        };
    }

    // Mano abierta
    if (indice && medio && anular && menique) {
        return {
            nombre: "Mano abierta",
            accion: "mano_abierta"
        };
    }

    // Dos dedos
    if (indice && medio && !anular && !menique) {
        return {
            nombre: "Dos dedos",
            accion: "dos_dedos"
        };
    }

    // Puño
    if (!indice && !medio && !anular && !menique) {
        return {
            nombre: "Puño",
            accion: "puno"
        };
    }

    return null;
}

// ========================================
// ENVIAR ORDEN A COCINA
// ========================================

function enviarGesto(accion) {
    document.dispatchEvent(
        new CustomEvent("smarthome:gesto", {
            detail: { accion }
        })
    );

    console.log("Gesto enviado:", accion);
}

// ========================================
// PROCESAMIENTO DE VIDEO
// ========================================


function procesarVideo() {
    if (!detector || video.readyState < 2) {
        animacion = requestAnimationFrame(procesarVideo);
        return;
    }

    if (video.currentTime !== ultimoTiempoVideo) {
        ultimoTiempoVideo = video.currentTime;

        // Ajustar el canvas al tamaño real del video.
        if (
            canvas.width !== video.videoWidth ||
            canvas.height !== video.videoHeight
        ) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
        }

        // Limpiar los dibujos del fotograma anterior.
        contextoCanvas.clearRect(
            0,
            0,
            canvas.width,
            canvas.height
        );

        const resultado = detector.detectForVideo(
            video,
            performance.now()
        );

        const mano = resultado.landmarks?.[0];

        if (mano) {

            // Dibujar conexiones entre los puntos de la mano.
            drawingUtils.drawConnectors(
                mano,
                HandLandmarker.HAND_CONNECTIONS,
                {
                    color: "#00FFAA",
                    lineWidth: 4
                }
            );

            // Dibujar los 21 puntos de referencia.
            drawingUtils.drawLandmarks(
                mano,
                {
                    color: "#FF3B81",
                    fillColor: "#FFFFFF",
                    lineWidth: 2,
                    radius: 5
                }
            );

            // Reconocer el gesto.
            const gesto = reconocerGesto(mano);

            if (gesto) {
                const ahora = Date.now();

                gestoDetectado.textContent =
                    `Detectado: ${gesto.nombre}`;

                if (gestoActual !== gesto.accion) {
                    gestoActual = gesto.accion;
                    inicioGesto = ahora;
                }

                const estable =
                    ahora - inicioGesto >= TIEMPO_ESTABILIDAD;

                if (
                    estable &&
                    ultimoGestoEmitido !== gesto.accion
                ) {
                    enviarGesto(gesto.accion);
                    ultimoGestoEmitido = gesto.accion;
                }

            } else {
                gestoActual = null;
                ultimoGestoEmitido = null;

                gestoDetectado.textContent =
                    "Mano detectada. Gesto no reconocido.";
            }

        } else {
            gestoActual = null;
            ultimoGestoEmitido = null;

            gestoDetectado.textContent =
                "Coloca tu mano frente a la cámara.";
        }
    }

    animacion = requestAnimationFrame(procesarVideo);
}


// ========================================
// INICIAR CÁMARA
// ========================================

async function iniciarCamara() {
    try {
        btnIniciar.disabled = true;

        await inicializarDetector();

        flujoCamara = await navigator.mediaDevices.getUserMedia({
            video: {
                facingMode: "user",
                width: { ideal: 640 },
                height: { ideal: 480 }
            },
            audio: false
        });

        video.srcObject = flujoCamara;
        await video.play();

        estadoCamara.textContent = "Cámara activa";
        estadoCamara.classList.add("activa");

        btnDetener.disabled = false;

        ultimoTiempoVideo = -1;
        procesarVideo();

    } catch (error) {
        console.error("Error al iniciar cámara:", error);

        estadoCamara.textContent = "Error de cámara";
        gestoDetectado.textContent =
            "Verifica los permisos de cámara y vuelve a intentar.";

        btnIniciar.disabled = false;
    }
}

// ========================================
// DETENER CÁMARA
// ========================================

function detenerCamara() {
    if (animacion) {
        cancelAnimationFrame(animacion);
        animacion = null;
    }

    if (flujoCamara) {
        flujoCamara.getTracks().forEach(track => track.stop());
        flujoCamara = null;
    }

    video.srcObject = null;

    estadoCamara.textContent = "Cámara desconectada";
    estadoCamara.classList.remove("activa");

    gestoDetectado.textContent = "Reconocimiento detenido.";

    btnIniciar.disabled = false;
    btnDetener.disabled = true;

    gestoActual = null;
    ultimoGestoEmitido = null;
}

// ========================================
// EVENTOS
// ========================================

btnIniciar.addEventListener("click", iniciarCamara);
btnDetener.addEventListener("click", detenerCamara);

console.log("Módulo de gestos de Cocina preparado.");
