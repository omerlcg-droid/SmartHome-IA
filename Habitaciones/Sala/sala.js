
import {
    HandLandmarker,
    FilesetResolver
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";

/* =====================================
   ELEMENTOS HTML
===================================== */

const $ = (id) => document.getElementById(id);

const video = $("camera");
const cameraBtn = $("cameraBtn");
const cameraPlaceholder = $("cameraPlaceholder");
const cameraStatus = $("cameraStatus");
const handStatus = $("handStatus");
const gestureName = $("gestureName");
const historyList = $("historyList");

/* =====================================
   ESTADO DE LOS DISPOSITIVOS
===================================== */

const estados = {
    luz: false,
    tv: false,
    ventilador: false,
    ventana: false
};

let handLandmarker = null;
let cameraStream = null;
let animationId = null;
let camaraActiva = false;
let iniciandoCamara = false;

let gestoActual = "";
let framesGesto = 0;
let framesSinGesto = 0;
let ultimoGestoEjecutado = 0;

const FRAMES_NECESARIOS = 7;
const FRAMES_REARME = 5;
const TIEMPO_ENTRE_GESTOS = 1200;

/* =====================================
   HISTORIAL
===================================== */

function registrarHistorial(mensaje) {
    if (!historyList) return;

    const elementoVacio = historyList.querySelector(".empty-history");
    if (elementoVacio) elementoVacio.remove();

    const item = document.createElement("li");
    const hora = new Date().toLocaleTimeString("es-PE", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });

    const icono = document.createElement("span");
    icono.textContent = "●";

    const texto = document.createTextNode(`${hora} — ${mensaje}`);

    item.appendChild(icono);
    item.appendChild(texto);

    historyList.prepend(item);

    // Limitar el historial a 30 acciones
    while (historyList.children.length > 30) {
        historyList.lastElementChild.remove();
    }
}

/* =====================================
   ACTUALIZAR INTERFAZ
===================================== */

function actualizarInterfaz() {
    // LUZ
    $("lamp")?.classList.toggle("on", estados.luz);

    if ($("lampStatus")) {
        $("lampStatus").textContent = estados.luz ? "Encendida" : "Apagada";
    }

    if ($("lampBtn")) {
        $("lampBtn").textContent = estados.luz ? "Apagar" : "Encender";
    }

    // TELEVISOR
    $("tv")?.classList.toggle("on", estados.tv);

    if ($("tvStatus")) {
        $("tvStatus").textContent = estados.tv ? "Encendido" : "Apagado";
    }

    if ($("tvBtn")) {
        $("tvBtn").textContent = estados.tv ? "Apagar" : "Encender";
    }

    if ($("tvText")) {
        $("tvText").textContent = estados.tv ? "REPRODUCIENDO" : "EN ESPERA";
    }

    // VENTILADOR
    $("fan")?.classList.toggle("on", estados.ventilador);

    if ($("fanStatus")) {
        $("fanStatus").textContent = estados.ventilador ? "Encendido" : "Apagado";
    }

    if ($("fanBtn")) {
        $("fanBtn").textContent = estados.ventilador ? "Apagar" : "Encender";
    }

    // VENTANA
    $("window")?.classList.toggle("open", estados.ventana);

    if ($("windowStatus")) {
        $("windowStatus").textContent = estados.ventana ? "ABIERTA" : "CERRADA";
    }

    if ($("windowControlStatus")) {
        $("windowControlStatus").textContent = estados.ventana ? "Abierta" : "Cerrada";
    }
}

/* =====================================
   CONTROL DE DISPOSITIVOS
===================================== */

function controlarDispositivo(dispositivo, encender, origen = "Manual") {
    if (!(dispositivo in estados)) return;

    // La ventana tiene su propia función
    if (dispositivo === "ventana") {
        controlarVentana(encender ? "abrir" : "cerrar", origen);
        return;
    }

    if (estados[dispositivo] === encender) return;

    estados[dispositivo] = encender;
    actualizarInterfaz();

    const nombres = {
        luz: "Luz",
        tv: "Televisor",
        ventilador: "Ventilador"
    };

    registrarHistorial(
        `${nombres[dispositivo]} ${encender ? "encendido" : "apagado"} (${origen})`
    );

    document.dispatchEvent(new CustomEvent("smarthome:device-changed", {
        detail: {
            dispositivo,
            encendido: encender,
            origen
        }
    }));
}

function alternarDispositivo(dispositivo) {
    controlarDispositivo(
        dispositivo,
        !estados[dispositivo],
        "Manual"
    );
}

/* =====================================
   CONTROL DE VENTANA
===================================== */

function controlarVentana(accion, origen = "Manual") {
    const abrir = accion === "abrir";

    if (estados.ventana === abrir) return;

    estados.ventana = abrir;
    actualizarInterfaz();

    registrarHistorial(
        `Ventana ${abrir ? "abierta" : "cerrada"} (${origen})`
    );

    document.dispatchEvent(new CustomEvent("smarthome:window-changed", {
        detail: {
            abierta: abrir,
            origen
        }
    }));
}

/* =====================================
   BOTONES MANUALES
===================================== */

$("lampBtn")?.addEventListener("click", () => {
    alternarDispositivo("luz");
});

$("tvBtn")?.addEventListener("click", () => {
    alternarDispositivo("tv");
});

$("fanBtn")?.addEventListener("click", () => {
    alternarDispositivo("ventilador");
});

$("windowOpenBtn")?.addEventListener("click", () => {
    controlarVentana("abrir");
});

$("windowCloseBtn")?.addEventListener("click", () => {
    controlarVentana("cerrar");
});

$("clearHistory")?.addEventListener("click", () => {
    historyList.innerHTML = `
        <li class="empty-history">
            Todavía no hay acciones registradas.
        </li>
    `;
});

/* =====================================
   CARGAR MODELO MEDIAPIPE
===================================== */

async function cargarModelo() {
    if (handLandmarker) return;

    const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );

    try {
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath:
                    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
                delegate: "GPU"
            },
            runningMode: "VIDEO",
            numHands: 1
        });
    } catch (error) {
        console.warn("No se pudo usar GPU. Probando CPU...", error);

        handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
                modelAssetPath:
                    "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
                delegate: "CPU"
            },
            runningMode: "VIDEO",
            numHands: 1
        });
    }
}

/* =====================================
   INICIAR CÁMARA
===================================== */

async function iniciarCamara() {
    if (camaraActiva || iniciandoCamara) return;

    iniciandoCamara = true;
    cameraBtn.disabled = true;
    cameraBtn.textContent = "Iniciando cámara...";

    try {
        if (!navigator.mediaDevices?.getUserMedia) {
            throw new Error(
                "El navegador no permite acceder a la cámara. Utiliza localhost o HTTPS."
            );
        }

        // Solicitar cámara
        cameraStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
                facingMode: "user",
                width: { ideal: 640 },
                height: { ideal: 480 }
            }
        });

        // Conectar cámara al vídeo
        video.srcObject = cameraStream;
        video.muted = true;
        video.autoplay = true;
        video.playsInline = true;
        video.style.display = "block";

        // Esperar a que el vídeo tenga dimensiones
        await new Promise((resolve, reject) => {
            if (video.readyState >= 1 && video.videoWidth > 0) {
                resolve();
                return;
            }

            video.onloadedmetadata = () => resolve();

            video.onerror = () => reject(
                new Error("No se pudo cargar el vídeo de la cámara.")
            );
        });

        await video.play();

        console.log(
            "Cámara reproduciéndose:",
            video.videoWidth,
            video.videoHeight
        );

        // Cargar detector
        cameraStatus.textContent = "Cargando IA...";
        await cargarModelo();

        camaraActiva = true;
        cameraPlaceholder?.classList.add("hidden");
        cameraStatus.textContent = "Activa";
        cameraStatus.classList.add("active");
        cameraBtn.textContent = "Desactivar cámara";

        handStatus.textContent = "Buscando mano...";
        registrarHistorial("Cámara activada");

        detectarEnVideo();

    } catch (error) {
        console.error("Error de cámara:", error);

        detenerCamara();

        cameraStatus.textContent = "Error";
        handStatus.textContent = "No disponible";

        alert(
            "No se pudo iniciar la cámara.\n\n" +
            error.message +
            "\n\nComprueba los permisos de cámara y que ninguna otra aplicación la esté utilizando."
        );

    } finally {
        iniciandoCamara = false;
        cameraBtn.disabled = false;

        if (!camaraActiva) {
            cameraBtn.textContent = "Activar cámara";
        }
    }
}

/* =====================================
   DETENER CÁMARA
===================================== */

function detenerCamara() {
    camaraActiva = false;

    if (animationId !== null) {
        cancelAnimationFrame(animationId);
        animationId = null;
    }

    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }

    if (video) {
        video.pause();
        video.srcObject = null;
    }

    cameraPlaceholder?.classList.remove("hidden");

    cameraStatus.textContent = "Desactivada";
    cameraStatus.classList.remove("active");

    handStatus.textContent = "Sin detectar";
    gestureName.textContent = "Ninguno";

    cameraBtn.textContent = "Activar cámara";

    gestoActual = "";
    framesGesto = 0;
    framesSinGesto = 0;

    posicionInicialX = null;
    movimientoEnCurso = false;
}

cameraBtn?.addEventListener("click", () => {
    if (camaraActiva) {
        detenerCamara();
        registrarHistorial("Cámara desactivada");
    } else {
        iniciarCamara();
    }
});

/* =====================================
   DETECTAR MANO EN EL VÍDEO
===================================== */

let ultimoVideoTime = -1;

function detectarEnVideo() {
    if (!camaraActiva || !handLandmarker) return;

    if (video.readyState >= 2 && video.currentTime !== ultimoVideoTime) {
        ultimoVideoTime = video.currentTime;

        const resultado = handLandmarker.detectForVideo(
            video,
            performance.now()
        );

        if (resultado.landmarks && resultado.landmarks.length > 0) {
            const puntos = resultado.landmarks[0];

            handStatus.textContent = "Mano detectada";

            const huboMovimiento = detectarMovimientoVentana(puntos);

            if (huboMovimiento) {
                reiniciarEstabilidad();
            } else if (!movimientoEnCurso) {
                const gesto = clasificarGesto(puntos);
                procesarGestoEstable(gesto);
            }

        } else {
            handStatus.textContent = "Sin detectar";
            reiniciarEstabilidad();
            reiniciarMovimiento();
        }
    }

    animationId = requestAnimationFrame(detectarEnVideo);
}

/* =====================================
   CLASIFICACIÓN BÁSICA DE GESTOS
===================================== */

// Índices de los puntos de cada dedo en MediaPipe
const dedos = [
    { punta: 8, articulacion: 6 },
    { punta: 12, articulacion: 10 },
    { punta: 16, articulacion: 14 },
    { punta: 20, articulacion: 18 }
];

function clasificarGesto(puntos) {
    const pulgarPunta = puntos[4];
    const pulgarBase = puntos[2];

    // Detectar dedos extendidos
    const dedosExtendidos = dedos.map(dedo => {
        return puntos[dedo.punta].y < puntos[dedo.articulacion].y;
    });

    const cantidadExtendidos = dedosExtendidos.filter(Boolean).length;

    // Palma abierta
    if (cantidadExtendidos === 4) {
        return "palma";
    }

    // Puño cerrado
    if (cantidadExtendidos === 0) {
        const pulgarCerca =
            Math.abs(pulgarPunta.x - puntos[9].x) < 0.18 &&
            Math.abs(pulgarPunta.y - puntos[9].y) < 0.20;

        if (pulgarCerca) return "puño";
    }

    // Pulgar arriba o abajo
    const otrosDedosDoblados = cantidadExtendidos <= 1;

    if (otrosDedosDoblados) {
        const pulgarArriba =
            pulgarPunta.y < pulgarBase.y - 0.12;

        const pulgarAbajo =
            pulgarPunta.y > pulgarBase.y + 0.12;

        if (pulgarArriba) return "pulgar_arriba";
        if (pulgarAbajo) return "pulgar_abajo";
    }

    return "";
}

/* =====================================
   ESTABILIDAD DEL GESTO
===================================== */

function reiniciarEstabilidad() {
    framesSinGesto++;

    if (framesSinGesto >= FRAMES_REARME) {
        gestoActual = "";
        framesGesto = 0;
        gestureName.textContent = "Ninguno";
    }
}

function procesarGestoEstable(gesto) {
    if (!gesto) {
        reiniciarEstabilidad();
        return;
    }

    framesSinGesto = 0;

    if (gesto === gestoActual) {
        framesGesto++;
    } else {
        gestoActual = gesto;
        framesGesto = 1;
    }

    gestureName.textContent = nombreGesto(gesto);

    if (framesGesto >= FRAMES_NECESARIOS) {
        const ahora = Date.now();

        if (ahora - ultimoGestoEjecutado > TIEMPO_ENTRE_GESTOS) {
            ejecutarGesto(gesto);
            ultimoGestoEjecutado = ahora;
        }

        // Evitar repetir el mismo gesto mientras la mano sigue quieta
        framesGesto = 0;
    }
}

function nombreGesto(gesto) {
    const nombres = {
        palma: "Palma abierta",
        puño: "Puño cerrado",
        pulgar_arriba: "Pulgar arriba",
        pulgar_abajo: "Pulgar abajo"
    };

    return nombres[gesto] || gesto;
}

/* =====================================
   EJECUTAR GESTOS
===================================== */

function ejecutarGesto(gesto) {
    switch (gesto) {
        case "palma":
            controlarDispositivo("ventilador", true, "Gesto");
            break;

        case "puño":
            controlarDispositivo("ventilador", false, "Gesto");
            break;

        case "pulgar_arriba":
            controlarDispositivo("tv", true, "Gesto");
            break;

        case "pulgar_abajo":
            controlarDispositivo("tv", false, "Gesto");
            break;
    }
}

/* =====================================
   MOVIMIENTO HORIZONTAL PARA VENTANA
===================================== */

let posicionInicialX = null;
let posicionActualX = null;
let tiempoInicioMovimiento = 0;
let movimientoEnCurso = false;
let ultimoMovimientoVentana = 0;

const UMBRAL_MOVIMIENTO = 0.20;
const TIEMPO_MINIMO_MOVIMIENTO = 100;
const TIEMPO_ENTRE_MOVIMIENTOS = 1500;

function detectarMovimientoVentana(puntos) {
    const ahora = Date.now();

    // Coordenada horizontal de la muñeca
    const x = puntos[0].x;

    if (posicionInicialX === null) {
        posicionInicialX = x;
        posicionActualX = x;
        tiempoInicioMovimiento = ahora;
        movimientoEnCurso = false;
        return false;
    }

    const desplazamiento = x - posicionInicialX;

    // Considerar que existe un movimiento horizontal
    if (Math.abs(desplazamiento) > 0.07) {
        movimientoEnCurso = true;
    }

    // Si el movimiento no supera el umbral, todavía no hay orden
    if (Math.abs(desplazamiento) < UMBRAL_MOVIMIENTO) {
        posicionActualX = x;
        return movimientoEnCurso;
    }

    // Evitar activar repetidamente la ventana
    if (ahora - ultimoMovimientoVentana < TIEMPO_ENTRE_MOVIMIENTOS) {
        reiniciarMovimiento();
        return true;
    }

    if (ahora - tiempoInicioMovimiento < TIEMPO_MINIMO_MOVIMIENTO) {
        return true;
    }

    /*
       El vídeo está reflejado horizontalmente para verse como un espejo.
       Por eso, mover la mano hacia la derecha en pantalla reduce x.
    */

    if (desplazamiento < 0) {
        controlarVentana("abrir", "Gesto horizontal");
        gestureName.textContent = "Movimiento a la derecha";
    } else {
        controlarVentana("cerrar", "Gesto horizontal");
        gestureName.textContent = "Movimiento a la izquierda";
    }

    ultimoMovimientoVentana = ahora;
    reiniciarMovimiento();

    return true;
}

function reiniciarMovimiento() {
    posicionInicialX = null;
    posicionActualX = null;
    tiempoInicioMovimiento = 0;
    movimientoEnCurso = false;
}

/* =====================================
   INTEGRACIÓN CON OTROS MÓDULOS
===================================== */

document.addEventListener("smarthome:command", (event) => {
    const { dispositivo, accion } = event.detail || {};

    if (!dispositivo || !accion) return;

    const encender = accion === "encender" || accion === "abrir";

    if (dispositivo === "ventana") {
        controlarVentana(encender ? "abrir" : "cerrar", "Otro módulo");
    } else {
        controlarDispositivo(dispositivo, encender, "Otro módulo");
    }
});

/* =====================================
   API PÚBLICA DE LA SALA
===================================== */

window.SmartHome = {
    encenderLuz: () => controlarDispositivo("luz", true),
    apagarLuz: () => controlarDispositivo("luz", false),

    encenderTV: () => controlarDispositivo("tv", true),
    apagarTV: () => controlarDispositivo("tv", false),

    encenderVentilador: () => controlarDispositivo("ventilador", true),
    apagarVentilador: () => controlarDispositivo("ventilador", false),

    abrirVentana: () => controlarVentana("abrir"),
    cerrarVentana: () => controlarVentana("cerrar"),

    obtenerEstados: () => ({ ...estados }),

    detenerCamara
};

/* =====================================
   INICIALIZACIÓN
===================================== */

actualizarInterfaz();

console.log("SmartHome IA - Sala cargada correctamente.");
