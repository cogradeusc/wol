'use strict';

// Formato compatible con el cliente de oficina actual (wol.sh).
const BROKER = { host: 'zf0ebe07.ala.eu-central-1.emqxsl.com', port: 8084, path: '/mqtt' };
const COMMAND_TOPIC = 'command';
const $ = id => document.getElementById(id);
let client = null;
let username = '';
let connecting = false;

function showNotice(message, type = 'info') {
  const notice = $('notice');
  notice.textContent = message;
  notice.className = `notice ${type}`;
  notice.hidden = false;
}

function setConnecting(value) {
  connecting = value;
  $('login-button').disabled = value;
  $('login-button').textContent = value ? 'Conectando…' : 'Conectar →';
}

function showLogin() {
  $('control-view').hidden = true;
  $('login-view').hidden = false;
  $('password').value = '';
  $('account-name').textContent = '';
  username = '';
  setConnecting(false);
}

$('login-form').addEventListener('submit', event => {
  event.preventDefault();
  if (connecting) return;
  const user = $('username').value.trim();
  const password = $('password').value;
  if (!user || !password) {
    showNotice('Introduce tu usuario y contraseña.', 'error');
    return;
  }
  if (!window.Paho || !window.Paho.MQTT) {
    showNotice('No se ha podido cargar el componente de conexión. Comprueba tu conexión a Internet y recarga la página.', 'error');
    return;
  }
  setConnecting(true);
  showNotice('Conectando al servicio…');
  try {
    const randomBytes = crypto.getRandomValues(new Uint8Array(16));
    const clientId = `wol-web-${Array.from(randomBytes, byte => byte.toString(16).padStart(2, '0')).join('')}`;
    const connection = new Paho.MQTT.Client(BROKER.host, BROKER.port, BROKER.path, clientId);
    client = connection;
    connection.onConnectionLost = response => {
      if (client !== connection) return;
      client = null;
      showLogin();
      showNotice(response.errorCode === 0 ? 'Sesión cerrada.' : 'Se ha perdido la conexión. Vuelve a iniciar sesión.', response.errorCode === 0 ? 'info' : 'error');
    };
    connection.connect({
      userName: user, password, useSSL: true, timeout: 15, cleanSession: true,
      onSuccess: () => {
        if (client !== connection) return;
        username = user;
        $('password').value = '';
        $('account-name').textContent = user;
        $('login-view').hidden = true;
        $('control-view').hidden = false;
        setConnecting(false);
        showNotice('Conexión establecida. Ya puedes enviar la orden de encendido.');
      },
      onFailure: () => {
        if (client !== connection) return;
        client = null;
        setConnecting(false);
        $('password').value = '';
        showNotice('No se ha podido conectar. Comprueba tus credenciales y tu conexión e inténtalo de nuevo.', 'error');
      }
    });
  } catch (error) {
    client = null;
    setConnecting(false);
    $('password').value = '';
    showNotice('No se ha podido iniciar la conexión. Comprueba tu conexión e inténtalo de nuevo.', 'error');
  }
});

$('power-button').addEventListener('click', () => {
  if (!client || !client.isConnected()) {
    showNotice('No hay conexión con el servicio. Vuelve a iniciar sesión.', 'error');
    return;
  }
  try {
    const message = new Paho.MQTT.Message(username);
    message.destinationName = COMMAND_TOPIC;
    message.qos = 0;
    message.retained = false;
    client.send(message);
    showNotice('Orden enviada. Esta pantalla no puede confirmar que el equipo se haya encendido.', 'success');
  } catch (error) {
    showNotice('No se ha podido enviar la orden. Comprueba la conexión e inténtalo de nuevo.', 'error');
  }
});

$('logout-button').addEventListener('click', () => {
  const connection = client;
  client = null;
  if (connection && connection.isConnected()) connection.disconnect();
  showLogin();
  showNotice('Sesión cerrada.');
});
