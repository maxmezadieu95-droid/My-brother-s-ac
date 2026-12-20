const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const app = express();
const server = http.createServer(app);
const io = new Server(server);
app.use(express.static('public'));

const SERVICES = {
  repair:   { label: 'AC Repair',        base: 60 },
  tuneup:   { label: 'Maintenance / Tune-up', base: 45 },
  install:  { label: 'New AC Installation', base: 150 },
  gas:      { label: 'Refrigerant Recharge', base: 80 },
  emergency:{ label: 'Emergency (no cooling)', base: 110 },
};
const jobs = {};   // id -> job
const techs = {};  // socket.id -> {id,name,lat,lng,available}

const km = (a, b) => {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat/2)**2 + Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dLng/2)**2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const quote = (type, from, to) => {
  const s = SERVICES[type]; const d = to ? km(from, to) : 0;
  return Math.round(s.base + d * 1.5);
};
const openJobs = () => Object.values(jobs).filter(j => j.status === 'requested');
const pushTechs = () => io.emit('techs', Object.values(techs).map(t => ({ id: t.id, name: t.name, lat: t.lat, lng: t.lng, available: t.available })));

io.on('connection', socket => {
  socket.emit('services', SERVICES);
  socket.emit('openJobs', openJobs());
  pushTechs();

  socket.on('tech:online', t => {
    techs[socket.id] = { id: socket.id, name: t.name || 'Technician', lat: t.lat, lng: t.lng, available: true };
    pushTechs(); socket.emit('openJobs', openJobs());
  });
  socket.on('tech:location', p => {
    const t = techs[socket.id]; if (!t) return;
    t.lat = p.lat; t.lng = p.lng; pushTechs();
    const job = Object.values(jobs).find(j => j.techId === socket.id && ['accepted','enroute'].includes(j.status));
    if (job) io.to(job.customerId).emit('job:techLocation', { lat: p.lat, lng: p.lng, etaMin: Math.max(1, Math.round(km(p, job) / 0.5)) });
  });

  socket.on('job:request', d => {
    const id = 'J' + Date.now().toString(36);
    jobs[id] = { id, customerId: socket.id, name: d.name, phone: d.phone, type: d.type, notes: d.notes,
      lat: d.lat, lng: d.lng, address: d.address, status: 'requested', price: quote(d.type, d, null), created: Date.now() };
    socket.emit('job:update', jobs[id]);
    io.emit('openJobs', openJobs());
  });
  socket.on('job:accept', id => {
    const j = jobs[id], t = techs[socket.id];
    if (!j || !t || j.status !== 'requested') return socket.emit('job:taken');
    j.status = 'accepted'; j.techId = socket.id; j.techName = t.name;
    j.price = quote(j.type, t, j);
    t.available = false;
    io.to(j.customerId).emit('job:update', j);
    socket.emit('job:update', j);
    io.emit('openJobs', openJobs()); pushTechs();
  });
  socket.on('job:status', ({ id, status }) => {
    const j = jobs[id];
    if (!j || j.techId !== socket.id || !['enroute','arrived','completed'].includes(status)) return;
    j.status = status;
    if (status === 'completed' && techs[socket.id]) techs[socket.id].available = true;
    io.to(j.customerId).emit('job:update', j); socket.emit('job:update', j); pushTechs();
  });
  socket.on('job:cancel', id => {
    const j = jobs[id]; if (!j || j.customerId !== socket.id || j.status === 'completed') return;
    j.status = 'cancelled';
    if (j.techId) { if (techs[j.techId]) techs[j.techId].available = true; io.to(j.techId).emit('job:update', j); }
    socket.emit('job:update', j); io.emit('openJobs', openJobs()); pushTechs();
  });
  socket.on('job:rate', ({ id, stars }) => { if (jobs[id]) jobs[id].rating = stars; });
  socket.on('disconnect', () => { delete techs[socket.id]; pushTechs(); });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("My Brother's AC running on http://localhost:" + PORT));
