// Fake SMTP server for the isolated audit environment: accepts every message and delivers none.
import net from 'node:net';
net.createServer((socket) => {
  let data = false;
  socket.write('220 sink ESMTP\r\n');
  socket.on('data', (chunk) => {
    for (const line of chunk.toString().split('\r\n')) {
      if (data) { if (line === '.') { data = false; socket.write('250 queued\r\n'); } continue; }
      const cmd = line.slice(0, 4).toUpperCase();
      if (!cmd) continue;
      if (cmd === 'EHLO' || cmd === 'HELO') socket.write('250-sink\r\n250 OK\r\n');
      else if (cmd === 'DATA') { data = true; socket.write('354 go\r\n'); }
      else if (cmd === 'QUIT') { socket.write('221 bye\r\n'); socket.end(); }
      else socket.write('250 OK\r\n');
    }
  });
  socket.on('error', () => {});
}).listen(2525, '127.0.0.1', () => console.log('smtp sink on 2525'));
