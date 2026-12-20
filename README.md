# My Brother's AC – "Uber for AC service"
Customers request an AC technician; nearby technicians accept; both see live locations on a real map (Leaflet + OpenStreetMap, no API key needed).

## Run
    npm install
    npm start        # http://localhost:3000
Open it in two tabs/phones: one as **Customer**, one as **Technician** (click Go online).
Geolocation needs HTTPS or localhost.

## Flow
Request -> technician accepts -> on the way (live ETA) -> arrived -> completed -> rating.

## Going to production (needs your keys/accounts)
- Swap OSM tiles/geocoding for Google Maps/Mapbox (API key) for heavy traffic.
- Add a database (Postgres) + auth (Firebase/Auth0) – jobs/techs are in-memory now.
- Payments: Stripe. Push/SMS: Twilio or Firebase Cloud Messaging.
- Deploy: Render/Fly.io/Railway (needs a Node host with WebSockets).
