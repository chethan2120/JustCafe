# Deploy JustCafe to Hostinger

Your code is on GitHub: **https://github.com/suthansonu456-cmyk/JustCafes-**

## Prerequisites

1. **Hostinger VPS** (shared hosting does not support Node.js)
2. **MongoDB Atlas** free cluster: https://mongodb.com/atlas
3. A **domain** (optional; you can use the VPS IP)

---

## Step 1: MongoDB Atlas

1. Create account at [mongodb.com/atlas](https://www.mongodb.com/atlas)
2. Create a **free cluster**
3. **Database Access** → Add user (username + password)
4. **Network Access** → Add IP: `0.0.0.0/0` (allow all)
5. **Connect** → Get connection string → Copy it

---

## Step 2: Hostinger VPS Setup

1. Buy **VPS** (e.g. KVM 1)
2. Open **hPanel** → **VPS** → **SSH Access**
3. SSH into your server:

```bash
ssh root@<your-vps-ip>
```

## Step 3: Install Node.js

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt update
sudo apt install -y nodejs
node -v   # should show v20.x
```

## Step 4: Clone & Deploy

```bash
cd /var/www
git clone https://github.com/suthansonu456-cmyk/JustCafes-.git
cd JustCafes-
```

## Step 5: Create .env file

```bash
nano .env
```

Paste (replace with your values):

```
PORT=5000
MONGODB_URI=mongodb+srv://YOUR_USER:YOUR_PASSWORD@YOUR_CLUSTER.mongodb.net/JustCafes__cafe?retryWrites=true&w=majority
JWT_SECRET=your-secret-key-min-32-chars
CLIENT_ORIGIN=http://YOUR_VPS_IP:5000

ADMIN_DEFAULT_EMAIL=admin@yourdomain.com
ADMIN_DEFAULT_PASSWORD=admin123
```

Save: `Ctrl+O`, `Enter`, `Ctrl+X`

## Step 6: Build & Run

```bash
# Install deps and build frontend
npm install
npm run build

# Run with PM2 (keeps app running)
sudo npm install -g pm2
pm2 start index.js --name JustCafes--cafe
pm2 save
pm2 startup
```

## Step 7: Open Firewall

```bash
sudo ufw allow 5000
sudo ufw allow 80
sudo ufw enable
```

## Step 8: Access Your App

- **Frontend + API**: `http://YOUR_VPS_IP:5000`
- **Menu**: `http://YOUR_VPS_IP:5000/menu?table=1`
- **Kitchen**: `http://YOUR_VPS_IP:5000/kitchen`
- **Admin**: `http://YOUR_VPS_IP:5000/admin/login`

---

## Optional: Domain + Nginx + SSL

1. Point your domain (e.g. `cafe.yourdomain.com`) to the VPS IP
2. Install Nginx:

```bash
sudo apt install nginx
```

3. Create config:

```bash
sudo nano /etc/nginx/sites-available/JustCafes--cafe
```

```nginx
server {
    listen 80;
    server_name cafe.yourdomain.com;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/JustCafes--cafe /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

4. Update `.env`: `CLIENT_ORIGIN=https://cafe.yourdomain.com`

5. Install SSL (Let's Encrypt):

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d cafe.yourdomain.com
```

---

## Useful Commands

| Command | Action |
|---------|--------|
| `pm2 restart JustCafes--cafe` | Restart app |
| `pm2 logs JustCafes--cafe` | View logs |
| `pm2 stop JustCafes--cafe` | Stop app |
| `cd /var/www/JustCafes- && git pull && npm run build && pm2 restart JustCafes--cafe` | Update after code changes |
