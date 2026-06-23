# VVCE Smart Report Generator Web Application

This folder contains the complete, self-contained Next.js and Python web implementation of the **Vidyavardhaka College of Engineering (VVCE)** OEE Academic Report Generator.

The website features an enhanced, high-fidelity responsive user interface customized with sleek dark mode, glowing accents, and a step-by-step wizard layout designed to attract college students.

---

## 🚀 Tech Stack

- **Frontend**: Next.js 16 (React 19), TailwindCSS 4, TypeScript, Lucide Icons, and shadcn styling.
- **Backend API Routes**: Next.js API Routes (`app/api/generate` and `app/api/upload`) executing document compilation as a lightweight Python subprocess.
- **Report Engine**: Python (using `python-docx` and `reportlab`), reusing the exact OEE styling models and rules from the desktop generators (Times New Roman,Snug double margins, page numbering rules, section reordering, and image-to-caption mapping).

---

## 📁 Project Structure

- `app/page.tsx`: Premium multi-step Wizard form with section sorting, custom heading creation, and image uploading.
- `app/api/generate/route.ts`: API route converting JSON payloads into final DOCX/PDF reports by calling `generate_web.py`.
- `app/api/upload/route.ts`: Endpoint for uploading section screenshots/diagrams to the server.
- `generate_web.py`: CLI wrapper parsing payload JSON and feeding it to python document generators.
- `docx_generator.py`: Generates the Word document (snug borders, 1.15 line spacing, justified, and automatic bookmark pagination).
- `pdf_generator.py`: Compiles the PDF story (suppresses headers/footers on pages 1-3, offsets page numbering starting at page 4 as 1, justifies text, and generates dynamic INDEX entries).
- `reports/vvce_logo.jpeg`: Vidyavardhaka College of Engineering official logo.

---

## 💻 Local Setup & Development

### 1. Prerequisiutes
Ensure you have **Node.js** (v18+) and **Python** (3.8+) installed.

### 2. Install Web Dependencies
Inside the `website/` directory, run:
```bash
# Using pnpm
pnpm install

# Or using npm
npm install
```

### 3. Install Python Dependencies
Install the required python packages for file compilation:
```bash
pip install python-docx reportlab Pillow
```
*(Note: You do not need to install `PyQt5` on the web server; it is only required for the local desktop app)*

### 4. Run the Dev Server
```bash
pnpm dev
# or
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser to view the application.

---

## 🌐 Server Deployment Guide (`report.yashoneth.site`)

To deploy this application to your subdomain **`report.yashoneth.site`** on a Linux/Ubuntu VPS, follow these standard steps:

### 1. Server Environment Setup
Install Node, Python, and Git on your Linux VPS:
```bash
sudo apt update
sudo apt install nodejs npm python3 python3-pip python3-venv git nginx -y
```

### 2. Set Up Python Environment
Create a virtual environment inside your project path or install libraries globally:
```bash
pip3 install python-docx reportlab Pillow
```

### 3. Clone and Build Next.js App
Clone your repository to the server, navigate to the `website` directory, install packages, and build:
```bash
pnpm install
pnpm build
# or
npm install
npm run build
```

### 4. Manage Node Process with PM2
Install PM2 to run the Next.js server constantly in the background:
```bash
sudo npm install -g pm2
pm2 start npm --name "report-generator-web" -- run start -- --port 3000
pm2 save
pm2 startup
```

### 5. Configure Nginx Reverse Proxy
Create an Nginx configuration file for your subdomain:
```bash
sudo nano /etc/nginx/sites-available/report.yashoneth.site
```
Add the following configuration:
```nginx
server {
    listen 80;
    server_name report.yashoneth.site;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        
        # Adjust client body size limits to allow student image uploads
        client_max_body_size 10M;
    }
}
```
Enable the site and restart Nginx:
```bash
sudo ln -s /etc/theme/sites-available/report.yashoneth.site /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### 6. SSL Configuration (Let's Encrypt)
Add free HTTPS support using Certbot:
```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d report.yashoneth.site
```
Follow the certbot prompts, select redirect HTTP to HTTPS, and you're set! Your OEE Report Generator is fully deployed and secure!
