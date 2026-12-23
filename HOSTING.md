# Hosting BunnyHeist

One small program, `server.js`, does everything: it gives players the web page and it runs the online matches. It needs Node.js 18.2 or newer and nothing else. There is no database and nothing to build.

Files to put on the server: `server.js`, `package.json`, `index.html` and the `js` folder (plus `Dockerfile` if you use containers). The specs and tests can stay at home; the server refuses to hand them out anyway.

Players also need internet access, because the page loads its 3D library and fonts from public sites.

## 1. On your own computer

1. Install Node.js (the "LTS" version) from https://nodejs.org.
2. Open a terminal in the game folder.
3. Run `node server.js`
4. Open http://localhost:8080 in a browser.

To stop it, press Ctrl+C. To use another port:

- Windows PowerShell: `$env:PORT=8090; node server.js`
- Mac or Linux: `PORT=8090 node server.js`

Opening `index.html` by double-clicking it, or putting the files on a plain web host such as GitHub Pages, still works for one player, as the thief or as the guard. Only rounds with other people need this server.

## 2. With friends on the same Wi-Fi

1. Start the server as above. If Windows asks about the firewall, allow **private networks**.
2. Find your computer's address: `ipconfig` on Windows (the line "IPv4 Address"), or `ip addr` on Linux, or System Settings, Wi-Fi, Details on a Mac. It looks like `192.168.1.23`.
3. Friends open `http://192.168.1.23:8080`, with your number in place of that one.

## 3. On the internet, on a small rented server (VPS)

You need a server running Ubuntu 24.04 or similar, and a domain name. The steps use `game.example.com`; put your own name everywhere it appears. The small program Caddy sits in front of the game and takes care of https.

1. At your domain provider, add an **A record** for `game.example.com` with the server's IP address.
2. On the server, install the two programs and check that Node is 18.2 or newer:

       sudo apt update
       sudo apt install nodejs caddy
       node --version

3. Copy the files listed at the top into `/opt/dibs`.
4. Create `/etc/systemd/system/dibs.service`, so that the game starts by itself and restarts if it ever stops:

       [Unit]
       Description=BunnyHeist
       After=network.target

       [Service]
       WorkingDirectory=/opt/dibs
       ExecStart=/usr/bin/node server.js
       Environment=HOST=127.0.0.1 PORT=8080 TRUST_PROXY=1 ORIGIN=https://game.example.com
       Restart=always
       DynamicUser=yes
       ProtectSystem=strict
       ProtectHome=yes

       [Install]
       WantedBy=multi-user.target

5. Replace the contents of `/etc/caddy/Caddyfile` with:

       game.example.com {
           reverse_proxy 127.0.0.1:8080
       }

6. Open the web ports and start both:

       sudo ufw allow OpenSSH
       sudo ufw allow 80,443/tcp
       sudo ufw enable
       sudo systemctl daemon-reload
       sudo systemctl enable --now dibs
       sudo systemctl reload caddy

7. Open https://game.example.com. If something is wrong, read `sudo journalctl -u dibs -n 50`.

Do not open port 8080 to the internet. Only Caddy should talk to the game.

### If you use nginx instead of Caddy

Online play uses a WebSocket, a connection that stays open. nginx blocks it unless you add the "Upgrade" lines. Inside the `server` block that already has your https certificate:

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 75s;
    }

## 4. On a container host

Any host that runs a Docker container and **supports WebSockets** will do.

1. To try it at home: `docker build -t dibs .` and then `docker run -p 8080:8080 dibs`
2. Give the host this folder or the built image. It reads the port from `PORT`, which most hosts set for you.
3. Set `TRUST_PROXY=1`, and `ORIGIN` to your https address.
4. Run exactly **one** copy, with automatic scaling off. Rooms live in that copy's memory, so two copies would split your players.
5. Choose a plan that does not go to sleep, or the first visitor will wait and matches may be cut off.
6. If the host asks for a health check address, use `/healthz`.

## https needs wss

A page opened with `https://` may only use a secure WebSocket, `wss://`. The game picks the right one by itself: `https` page, `wss` connection. So all you need is a proxy that has the certificate **and** lets WebSocket upgrades through on the path `/ws`.

To check: open your site, press F12, choose Network, then WS, and start online play. The `ws` line should say **101**. If it shows 400, 404 or 502, the proxy is not passing the upgrade. If it shows 403, `ORIGIN` does not match your address.

If the page lives on a different site from the match server, add this line in `index.html` above the other scripts, and set `ORIGIN` on the server to the address of the page:

    <script>window.DIBS_SERVER='https://game.example.com'</script>

## Settings

All are optional environment variables.

| Name | Normal value | What it does |
|---|---|---|
| `PORT` | 8080 | Port to listen on |
| `HOST` | all addresses | `127.0.0.1` means "only this machine", right behind a proxy on the same server |
| `ORIGIN` | any | Your site's address, such as `https://game.example.com`. Other websites are then refused. Separate several with commas |
| `TRUST_PROXY` | 0 | How many proxies of yours are in front. Set 1 for Caddy, nginx and most hosts. Leave 0 if there is none, or players could fake their address |
| `MAX_PLAYERS` | 400 | Connections at once |
| `MAX_ROOMS` | 60 | Rooms at once |
| `MAX_PER_ADDRESS` | 16 | Connections from one home or office |

If you forget `TRUST_PROXY=1` behind a proxy, everyone seems to come from one address and the 17th player is turned away. The log prints a note when this happens.

## Good to know

- **Restarting ends the matches being played.** Update when it is quiet: copy the new files, then `sudo systemctl restart dibs`.
- **What is kept:** nothing is written to disk by the game. Names and addresses stay in memory only while needed, and the log has neither. Caddy, nginx or your host may keep their own logs.
- **Players:** a round needs 2 to 8 people. Every thief and every Sergeant is a person; the computer only plays the visitors. Somebody who loses the connection has 30 seconds to come back. After that, or when they leave, the round goes on without them, and ends when all thieves or all Sergeants are gone.
- **Drawings:** a player's own sketch travels as a text of at most 3000 characters, once to each player who can see it. The server takes messages of up to 4 KB. Of those over 1 KB a player may send 6 at once and then 12 a minute; more are refused, and a flood ends the connection. Drawings are gone when the round is over.
- **Names:** players choose their own names and strangers in quick-join rooms can see them. There is no chat and no word filter.
- **Big attacks:** the server limits what each visitor can do, but it cannot stop a very large flood. Your hosting company or a protection service in front has to do that.
- **Keep it fresh:** now and then run `sudo apt upgrade` to update Node and Caddy.

## Render (free)

New > Web Service > this repository. Runtime Node, branch `main`, build command `npm install`, start command `node server.js`, instance type Free, health check path `/healthz`.
Environment: `TRUST_PROXY=1`, and `ORIGIN` = the full address Render gives you (no slash at the end). Keep it at one instance: rooms live in memory.
The server also needs `manifest.webmanifest`, `icon-192.png` and `icon-512.png` beside `index.html`.
