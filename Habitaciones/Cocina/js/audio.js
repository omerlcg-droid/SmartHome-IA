
// ========================================
// SMART HOME IA - RECONOCIMIENTO DE AUDIO
// Ambiente: Cocina
// ========================================

// Elementos
const estadoMicrofono = document.getElementById("estadoMicrofono");
const nivelAudio = document.getElementById("nivelAudio");
const eventoAudio = document.getElementById("eventoAudio");

const btnIniciarAudio = document.getElementById("btnIniciarAudio");
const btnDetenerAudio = document.getElementById("btnDetenerAudio");

// Recursos de audio
let flujoAudio = null;
let contextoAudio = null;
let analizador = null;
let datosAudio = null;
let fuenteAudio = null;

// Control de detección
let ejecutando = false;
let ultimoAplauso = 0;
let ruidoAmbiente = 0;

const INTERVALO_APLAUSOS = 1000;

// Umbrales iniciales, ajustables según el micrófono
const UMBRAL_PICO = 0.45;
const UMBRAL_RMS = 0.025;

// ========================================
// INICIAR MICRÓFONO
// ========================================

async function iniciarReconocimientoAudio() {
    try {
        btnIniciarAudio.disabled = true;

        flujoAudio = await navigator.mediaDevices.getUserMedia({
            audio: {
                echoCancellation: false,
                noiseSuppression: false,
                autoGainControl: false
            }
        });

        contextoAudio = new AudioContext();

        if (contextoAudio.state === "suspended") {
            await contextoAudio.resume();
        }

        analizador = contextoAudio.createAnalyser();
        analizador.fftSize = 2048;
        analizador.smoothingTimeConstant = 0;

        datosAudio = new Float32Array(analizador.fftSize);

        fuenteAudio = contextoAudio.createMediaStreamSource(flujoAudio);
        fuenteAudio.connect(analizador);

        ejecutando = true;

        estadoMicrofono.textContent = "Micrófono activo";
        estadoMicrofono.classList.add("activa");

        nivelAudio.textContent = "Escuchando...";
        eventoAudio.textContent = "Realiza un aplauso para probar.";

        btnDetenerAudio.disabled = false;

        analizarSonido();

    } catch (error) {
        console.error("Error al iniciar micrófono:", error);

        estadoMicrofono.textContent = "Error de micrófono";
        nivelAudio.textContent = "No se pudo acceder al micrófono";
        eventoAudio.textContent =
            "Verifica los permisos del navegador.";

        btnIniciarAudio.disabled = false;
    }
}

// ========================================
// CALCULAR INTENSIDAD DEL SONIDO
// ========================================

function obtenerIntensidad() {
    analizador.getFloatTimeDomainData(datosAudio);

    let sumaCuadrados = 0;
    let pico = 0;

    for (const muestra of datosAudio) {
        const valor = Math.abs(muestra);

        sumaCuadrados += muestra * muestra;

        if (valor > pico) {
            pico = valor;
        }
    }

    const rms = Math.sqrt(
        sumaCuadrados / datosAudio.length
    );

    return { rms, pico };
}

// ========================================
// DETECTAR APLAUSOS
// ========================================

function analizarSonido() {
    if (!ejecutando) return;

    const { rms, pico } = obtenerIntensidad();

    // Estimación gradual del ruido ambiente.
    if (pico < 0.35) {
        ruidoAmbiente =
            ruidoAmbiente * 0.95 + rms * 0.05;
    }

    const umbralDinamico = Math.max(
        UMBRAL_RMS,
        ruidoAmbiente * 3.5
    );

    const ahora = Date.now();

    const esAplauso =
        pico >= UMBRAL_PICO &&
        rms >= umbralDinamico;

    if (esAplauso && ahora - ultimoAplauso >= INTERVALO_APLAUSOS) {
        ultimoAplauso = ahora;

        registrarAplauso();
    }

    nivelAudio.textContent =
        `Intensidad: ${rms.toFixed(3)}`;

    requestAnimationFrame(analizarSonido);
}

// ========================================
// ENVIAR EVENTO A COCINA
// ========================================

function registrarAplauso() {
    eventoAudio.textContent = "¡Aplauso detectado!";

    console.log("Aplauso detectado correctamente.");

    document.dispatchEvent(
        new CustomEvent("smarthome:audio", {
            detail: {
                accion: "aplauso"
            }
        })
    );
}

// ========================================
// DETENER MICRÓFONO
// ========================================

async function detenerReconocimientoAudio() {
    ejecutando = false;

    if (flujoAudio) {
        flujoAudio.getTracks().forEach(track => track.stop());
        flujoAudio = null;
    }

    if (fuenteAudio) {
        fuenteAudio.disconnect();
        fuenteAudio = null;
    }

    if (contextoAudio) {
        await contextoAudio.close();
        contextoAudio = null;
    }

    analizador = null;
    datosAudio = null;

    estadoMicrofono.textContent = "Micrófono desconectado";
    estadoMicrofono.classList.remove("activa");

    nivelAudio.textContent = "Reconocimiento detenido";
    eventoAudio.textContent = "Activa el micrófono para continuar.";

    btnIniciarAudio.disabled = false;
    btnDetenerAudio.disabled = true;
}

// ========================================
// EVENTOS
// ========================================

btnIniciarAudio.addEventListener(
    "click",
    iniciarReconocimientoAudio
);

btnDetenerAudio.addEventListener(
    "click",
    detenerReconocimientoAudio
);

console.log("Módulo de audio de Cocina preparado.");
