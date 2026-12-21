# GlobalHire Job Clipper (Chrome Extension)

Save open jobs from **LinkedIn**, **Naukri**, **Indeed**, or **any company career website** directly into your GlobalHire AI workspace in one click.

## How to Install in Chrome / Edge / Brave

1. Open `chrome://extensions` in your browser.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked** and select this `chrome-extension` folder.
4. Click the **GlobalHire Job Clipper** icon, sign in with your GlobalHire AI account, and browse any job page:
   - **Current Job tab:** Click **Extract Job from Current Tab**, verify/edit details, and click **Save Job to GlobalHire AI**.
   - **Search Results tab:** Open a LinkedIn, Naukri, or Indeed search results page and click **Scan Visible Job Cards** to import multiple visible cards on demand.

> **Notes:**
> - Runs **only when you click** inside the popup (uses `activeTab` + `scripting`, no background crawling).
> - Default API URL is `http://localhost:3000/api/v1` (click **Settings** in the popup to switch to `http://localhost:8000/api/v1` or a deployed server URL).
