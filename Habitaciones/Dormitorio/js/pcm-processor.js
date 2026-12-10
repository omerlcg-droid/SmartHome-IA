class SmartHomePCMProcessor extends AudioWorkletProcessor {
  process(inputs, outputs) {
    const input = inputs[0]?.[0];
    if (input && input.length) {
      // Enviar una copia evita transferir el buffer administrado por el motor de audio.
      this.port.postMessage(new Float32Array(input));
    }
    for (const channel of outputs[0] || []) channel.fill(0);
    return true;
  }
}
registerProcessor('smarthome-pcm-processor', SmartHomePCMProcessor);
