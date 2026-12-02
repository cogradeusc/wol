'use strict';

// Formato compatible con el cliente de oficina actual (wol.sh).
const BROKER = { host: 'zf0ebe07.ala.eu-central-1.emqxsl.com', port: 8084, path: '/mqtt' };
const COMMAND_TOPIC = 'command';
const $ = id => document.getElementById(id);
let active = null;

function showNotice(message, type = 'info') {
  const notice = $('notice');
  notice.textContent = message;
  notice.className = `notice ${type}`;
  notice.hidden = false;
}

function finish(operation, message, type) {
  if (active !== operation) return;
  active = null;
  clearTimeout(operation.timer);
  try {
    if (operation.client && operation.client.isConnected()) operation.client.disconnect();
  } catch (_) { /* La conexión puede haberse cerrado al mismo tiempo. */ }
  $('send-button').disabled = false;
  $('send-button').textContent = 'Encender equipo';
  $('password').value = '';
  if (message) showNotice(message, type);
}

$('wake-form').addEventListener('submit', event => {
  event.preventDefault();
  if (active) return;
  const username = $('username').value.trim();
  const password = $('password').value;
  if (!username || !password) {
    showNotice('Introduce tu usuario y contraseña.', 'error');
    return;
  }
  if (!window.Paho || !window.Paho.MQTT) {
    showNotice('No se ha podido cargar el servicio. Recarga la página.', 'error');
    return;
  }

  const operation = { client: null, timer: null };
  active = operation;
  $('send-button').disabled = true;
  $('send-button').textContent = 'Enviando…';
  showNotice('Enviando orden…');
  operation.timer = setTimeout(() => finish(operation, 'Tiempo de espera agotado. Vuelve a intentarlo.', 'error'), 20000);
  try {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const id = `wol-web-${Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')}`;
    const client = new Paho.MQTT.Client(BROKER.host, BROKER.port, BROKER.path, id);
    operation.client = client;
    client.onConnectionLost = () => finish(operation, 'Conexión interrumpida. Vuelve a intentarlo.', 'error');
    client.onMessageDelivered = () => finish(operation, 'Orden de encendido enviada.', 'success');
    client.connect({
      userName: username, password, useSSL: true, timeout: 15, keepAliveInterval: 30, cleanSession: true,
      onSuccess: () => {
        if (active !== operation) {
          if (client.isConnected()) client.disconnect();
          return;
        }
        try {
          const message = new Paho.MQTT.Message(username);
          message.destinationName = COMMAND_TOPIC;
          message.qos = 1;
          message.retained = false;
          client.send(message);
        } catch (_) {
          finish(operation, 'No se ha podido enviar la orden.', 'error');
        }
      },
      onFailure: () => finish(operation, 'No se ha podido conectar. Comprueba tus credenciales y tu conexión.', 'error')
    });
  } catch (_) {
    finish(operation, 'No se ha podido iniciar la conexión.', 'error');
  }
});

// El cierre de página es de mejor esfuerzo; keepalive cubre pérdidas de red.
window.addEventListener('pagehide', () => {
  if (active) finish(active);
});
