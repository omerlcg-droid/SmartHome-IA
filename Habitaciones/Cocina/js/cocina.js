
const dispositivos = {
    iluminacion: {
        estado: false,
        acciones: {
            encender: true,
            apagar: false
        },
        etiquetas: {
            activo: "Encendido",
            inactivo: "Apagado"
        }
    },

    microondas: {
        estado: false,
        acciones: {
            activar: true,
            desactivar: false
        },
        etiquetas: {
            activo: "Activo",
            inactivo: "Inactivo"
        }
    },

    puerta: {
        estado: false,
        acciones: {
            abrir: true,
            cerrar: false
        },
        etiquetas: {
            activo: "Abierta",
            inactivo: "Cerrada"
        }
    }
};

const historial = document.getElementById("activity-list");

function registrarActividad(dispositivo, accion) {
    const vacio = historial.querySelector(".empty-message");

    if (vacio) {
        vacio.remove();
    }

    const nombres = {
        iluminacion: "Iluminación",
        microondas: "Microondas",
        puerta: "Puerta"
    };

    const elemento = document.createElement("div");
    elemento.className = "activity-item";

    const descripcion = document.createElement("span");
    descripcion.textContent = `${nombres[dispositivo]}: ${accion}`;

    const hora = document.createElement("time");
    hora.textContent = new Date().toLocaleTimeString("es-PE", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });

    elemento.append(descripcion, hora);
    historial.prepend(elemento);
}

function actualizarInterfaz(dispositivo) {
    const tarjeta = document.querySelector(
        `[data-device="${dispositivo}"]`
    );

    const configuracion = dispositivos[dispositivo];
    const activo = configuracion.estado;

    const estado = tarjeta.querySelector(".device-status");
    const boton = tarjeta.querySelector(".device-button");

    estado.textContent = activo
        ? configuracion.etiquetas.activo
        : configuracion.etiquetas.inactivo;

    estado.classList.toggle("active", activo);

    const acciones = {
        iluminacion: activo ? "apagar" : "encender",
        microondas: activo ? "desactivar" : "activar",
        puerta: activo ? "cerrar" : "abrir"
    };

    const textos = {
        encender: "Encender luz",
        apagar: "Apagar luz",
        activar: "Activar microondas",
        desactivar: "Desactivar microondas",
        abrir: "Abrir puerta",
        cerrar: "Cerrar puerta"
    };

    boton.dataset.action = acciones[dispositivo];
    boton.textContent = textos[acciones[dispositivo]];
}

function ejecutarComando(dispositivo, accion, origen = "manual") {
    const configuracion = dispositivos[dispositivo];

    if (!configuracion || !(accion in configuracion.acciones)) {
        return;
    }

    configuracion.estado = configuracion.acciones[accion];

    actualizarInterfaz(dispositivo);
    registrarActividad(dispositivo, accion);

    document.dispatchEvent(new CustomEvent("smarthome:comando", {
        detail: {
            ambiente: "cocina",
            dispositivo,
            accion,
            origen,
            estado: configuracion.estado
        }
    }));
}

document.querySelectorAll(".device-button").forEach(boton => {
    boton.addEventListener("click", () => {
        const tarjeta = boton.closest(".device-card");
        const dispositivo = tarjeta.dataset.device;
        const accion = boton.dataset.action;

        ejecutarComando(dispositivo, accion);
    });
});

document.getElementById("clear-history").addEventListener("click", () => {
    historial.innerHTML = `
        <p class="empty-message">
            Todavía no hay acciones registradas.
        </p>
    `;
});

Object.keys(dispositivos).forEach(actualizarInterfaz);

console.log("Módulo de Cocina iniciado correctamente.");



// ========================================
// RECEPCIÓN DE EVENTOS DE INTELIGENCIA ARTIFICIAL
// ========================================

const cooldownIA = {};
const TIEMPO_ESPERA_IA = 1200;

function recibirEventoIA(tipo, accion) {
    const ahora = Date.now();
    const clave = `${tipo}_${accion}`;

    // Evitar que una detección continua repita la acción.
    if (
        cooldownIA[clave] &&
        ahora - cooldownIA[clave] < TIEMPO_ESPERA_IA
    ) {
        return;
    }

    cooldownIA[clave] = ahora;

    switch (`${tipo}_${accion}`) {

        // CONTROL POR AUDIO
        case "audio_aplauso":
            ejecutarComando(
                "iluminacion",
                dispositivos.iluminacion.estado ? "apagar" : "encender",
                "audio"
            );
            break;

        // CONTROL POR GESTOS
        case "gesto_ok":
            ejecutarComando("microondas", "activar", "gesto");
            break;

        case "gesto_puno":
            ejecutarComando("microondas", "desactivar", "gesto");
            break;

        case "gesto_dos_dedos":
            ejecutarComando("puerta", "abrir", "gesto");
            break;

        case "gesto_mano_abierta":
            ejecutarComando("puerta", "cerrar", "gesto");
            break;

        default:
            console.warn("Evento IA no reconocido:", tipo, accion);
    }
}

// Escuchar eventos enviados por los módulos de IA.
document.addEventListener("smarthome:gesto", (event) => {
    recibirEventoIA("gesto", event.detail?.accion);
});

document.addEventListener("smarthome:audio", (event) => {
    recibirEventoIA("audio", event.detail?.accion);
});

console.log("Cocina: receptor de eventos IA preparado.");
