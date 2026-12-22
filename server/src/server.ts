import app from './app';
import { getListenHost } from './config';

const PORT = process.env.PORT || 3001;
// Loopback by default. Set HOST=0.0.0.0 only on a trusted network, ideally behind HTTPS.
const HOST = getListenHost();

app.listen(Number(PORT), HOST, () => {
  console.log(`Server running on http://${HOST}:${PORT}`);
});
