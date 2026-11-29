# Pharmacy-to-Pharmacy Stock Exchange & In-Chat Catalogue Sharing

## Overview & Architecture

The **Pharmacy-to-Pharmacy Exchange** is a pure peer-to-peer communication platform for verified pharmacies across Pakistan. It solves inventory shortages and stock transfers through direct branch chat, eliminating the compliance and regulatory liabilities associated with automated digital drug sales platforms.

---

### Core User Flow

1. **Left Column — Branch Directory (`BranchListPanel`)**:
   - Lists all verified branches (e.g., D.Watson Blue Area, D.Watson F-10, Shaheen Chemist).
   - Instant search filter by pharmacy name or city.
   - Clicking a branch opens the direct chat conversation immediately.

2. **Center Column — Active Direct Chat with In-Chat Catalogue Sharing**:
   - Real-time 1-to-1 chat between pharmacists.
   - Pharmacy A can click **"Share Stock"** / **"Share Catalogue"** right inside the chat.
   - The catalogue appears directly in the conversation stream as an interactive **Shared Catalogue Message Card**:
     - Shows title, item count, sender branch, and optional notes.
     - Includes a prominent **"Open Assistant & Catalogue"** button.

3. **Right Column — Docked Catalogue & AI Assistant Sidebar (`CatalogueSidebar`)**:
   - When Pharmacy B clicks **"Open Assistant & Catalogue"** on the chat card, a docked sidebar slides open right beside the chat.
   - **AI Stock Assistant**:
     - Embedded at the top of the sidebar.
     - Pharmacy B can ask natural language questions (e.g. *"Do you have Risek 20mg?"*, *"Which antibiotics are in stock?"*).
     - The AI analyzes the catalogue items in real time and answers immediately.
     - **Pharmacy B never needs to download or manually search through a CSV file.**
   - **Catalogue Browser**:
     - Interactive table of medicines (Medicine Name, Generic Formula, Dosage Form, Available Units, Price, Expiry Date).
     - Live search bar to filter items instantly.

4. **Shortage Broadcasts (`Shortage Requests & Chat`)**:
   - Secondary tab for broadcasting urgent medicine shortages across the network.
   - Includes the same in-chat catalogue sharing and docked AI sidebar support.

---

### Key Components

- **[`BranchListPanel.jsx`](file:///d:/Fyp/cwise/cwise/src/features/exchange/components/BranchListPanel.jsx)**: 3-column layout (Directory | Chat | Docked Sidebar).
- **[`CatalogueSidebar.jsx`](file:///d:/Fyp/cwise/cwise/src/features/exchange/components/CatalogueSidebar.jsx)**: Docked sidebar containing the AI Stock Assistant and catalogue list.
- **[`ShareCatalogueModal.jsx`](file:///d:/Fyp/cwise/cwise/src/features/exchange/components/ShareCatalogueModal.jsx)**: In-chat CSV upload modal targeting the active branch.
- **[`PharmacyExchangePage.jsx`](file:///d:/Fyp/cwise/cwise/src/features/exchange/pages/PharmacyExchangePage.jsx)**: Main hub defaulting to Branch Chat & Stock Sharing.
