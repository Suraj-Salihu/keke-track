import { useEffect, useMemo, useState } from "react";
import { supabase } from "./lib/supabase.js";
import AuthGate from "./AuthGate.jsx";
import {
  Activity, ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Bell, CalendarDays,
  CarFront, Check, ChevronDown, ChevronLeft, ChevronRight, CircleDollarSign,
  ClipboardList, Download, FileText, Gauge, LayoutDashboard, LogOut, Menu,
  Plus, Search, Settings, ShieldCheck, TrendingDown, TrendingUp, UserRound,
  Wallet, Wrench, X
} from "lucide-react";

const initialRemittances = [
  { id: 1, date: "2026-12-03", expected: 8000, received: 8000, note: "Daily remittance", status: "Paid" },
  { id: 2, date: "2026-12-02", expected: 8000, received: 6000, note: "Driver paid partially", status: "Partial" },
  { id: 3, date: "2026-12-01", expected: 8000, received: 8000, note: "Daily remittance", status: "Paid" },
  { id: 4, date: "2026-11-30", expected: 8000, received: 0, note: "No payment received", status: "Unpaid" },
  { id: 5, date: "2026-11-29", expected: 8000, received: 8000, note: "Daily remittance", status: "Paid" },
];

const initialTransactions = [
  { id: 1, date: "2026-12-03", type: "Deposit", category: "Daily remittance", description: "Driver's daily payment", amount: 8000 },
  { id: 2, date: "2026-12-02", type: "Deposit", category: "Daily remittance", description: "Part payment received", amount: 6000 },
  { id: 3, date: "2026-12-02", type: "Expense", category: "Repair", description: "Tyre repair", amount: 3000 },
  { id: 4, date: "2026-12-01", type: "Deposit", category: "Daily remittance", description: "Driver's daily payment", amount: 8000 },
  { id: 5, date: "2026-11-30", type: "Deposit", category: "Daily remittance", description: "Driver payment", amount: 8000 },
];

const initialMaintenance = [
  { id: 1, date: "2026-12-02", item: "Tyre repair", category: "Repair", cost: 3000, details: "Puncture repair", status: "Completed" },
  { id: 2, date: "2026-11-25", item: "Engine oil", category: "Replacement", cost: 6500, details: "Engine oil changed", status: "Completed" },
];

const initialDebts = [
  { id: 1, date: "2026-12-02", description: "Unpaid part of daily remittance", amount: 2000, paid: 0, source: "Driver", status: "Outstanding" },
];

const transactionTypeByCategory = Object.freeze({
  Deposit: "deposit",
  Withdrawal: "expense",
  "Owner transfer": "owner_transfer",
  "Other expense": "expense"
});

const money = (n) => new Intl.NumberFormat("en-NG", {
  style: "currency", currency: "NGN", maximumFractionDigits: 0
}).format(Number(n || 0));

const prettyDate = (value) => new Date(`${value}T12:00:00`).toLocaleDateString("en-NG", {
  day: "2-digit", month: "short", year: "numeric"
});

const todayISO = () => new Date().toLocaleDateString("en-CA");

function Status({ value }) {
  const cls = value === "Paid" || value === "Completed" ? "good" :
    value === "Partial" ? "warn" : "bad";
  return <span className={`status ${cls}`}>{value}</span>;
}

function Modal({ title, onClose, children }) {
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className="modal">
        <div className="modal-head">
          <h3>{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><X size={19} /></button>
        </div>
        {children}
      </section>
    </div>
  );
}

function Field({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function DashboardApp({ role, profile, onSignOut }) {
  const [page, setPage] = useState("dashboard");
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const handleInstallAvailable = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };

    const handleInstalled = () => {
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleInstallAvailable);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleInstallAvailable);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPrompt) return;

    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;

    if (outcome === "accepted") {
      setInstallPrompt(null);
    }
  };

  const [mobileNav, setMobileNav] = useState(false);
  const [modal, setModal] = useState("");
  const [selectedDebt, setSelectedDebt] = useState(null);
  const [selectedTransaction, setSelectedTransaction] = useState(null);
  const [resetConfirm, setResetConfirm] = useState(false);
  const [resetPhrase, setResetPhrase] = useState("");
  const [repaymentAmount, setRepaymentAmount] = useState("");
  const [search, setSearch] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [remittances, setRemittances] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [maintenance, setMaintenance] = useState([]);
  const [debts, setDebts] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState("");
  const [form, setForm] = useState({ date: todayISO(), expected: "8000", received: "", note: "", description: "", amount: "", category: "Repair", transactionCategory: "Deposit", item: "", details: "" });

  useEffect(() => {
    let cancelled = false;

    async function loadDashboardData() {
      setLoadingData(true);
      setLoadError("");

      try {
        const [remittanceResult, transactionResult, maintenanceResult, debtResult] =
          await Promise.all([
            supabase.from("remittances").select("*").eq("vehicle_id", 1).order("remittance_date", { ascending: false }),
            supabase.from("transactions").select("*").eq("vehicle_id", 1).order("transaction_date", { ascending: false }),
            supabase.from("maintenance").select("*").eq("vehicle_id", 1).order("maintenance_date", { ascending: false }),
            supabase.from("debts").select("*").eq("vehicle_id", 1).order("created_at", { ascending: false })
          ]);

        const error =
          remittanceResult.error ||
          transactionResult.error ||
          maintenanceResult.error ||
          debtResult.error;

        if (error) throw error;

        if (cancelled) return;

        setRemittances((remittanceResult.data || []).map(row => {
          const expected = Number(row.expected_amount || 0);
          const received = Number(row.received_amount || 0);

          return {
            id: row.id,
            date: row.remittance_date,
            expected,
            received,
            note: row.notes || "Daily remittance",
            status: received >= expected ? "Paid" : received > 0 ? "Partial" : "Unpaid"
          };
        }));

        setTransactions((transactionResult.data || []).map(row => ({
          id: row.id,
          transactionType: row.transaction_type,
          remittanceId: row.remittance_id,
          maintenanceId: row.maintenance_id,
          debtId: row.debt_id,
          date: row.transaction_date,
          type: ({
            deposit: "Deposit",
            expense: "Expense",
            owner_transfer: "Transfer",
            debt_repayment: "Deposit",
            other_income: "Deposit"
          })[row.transaction_type] || row.transaction_type,
          category: row.category,
          description: row.description || row.category,
          amount: Number(row.amount || 0)
        })));

        setMaintenance((maintenanceResult.data || []).map(row => ({
          id: row.id,
          date: row.maintenance_date,
          item: row.maintenance_type,
          category: row.maintenance_type,
          details: row.description,
          cost: Number(row.cost || 0),
          status: "Completed"
        })));

        setDebts((debtResult.data || []).map(row => ({
          id: row.id,
          date: row.created_at?.slice(0, 10) || "",
          description: row.notes || "Outstanding debt",
          source: row.debtor_name,
          amount: Number(row.original_amount || 0),
          paid: Number(row.amount_paid || 0),
          status: Number(row.outstanding_amount || 0) <= 0 ? "Settled" : "Outstanding"
        })));
      } catch (error) {
        if (!cancelled) {
          setLoadError(error.message || "Could not load dashboard data.");
        }
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    }

    loadDashboardData();

    return () => {
      cancelled = true;
    };
  }, []);

  const isOwner = role === "owner";
  const nav = [
    { id: "dashboard", label: "Overview", icon: LayoutDashboard },
    { id: "remittances", label: "Daily remittances", icon: CircleDollarSign },
    { id: "transactions", label: "Cash ledger", icon: Wallet },
    { id: "maintenance", label: "Repairs & replacements", icon: Wrench },
    { id: "debts", label: "Outstanding debts", icon: ClipboardList },
    { id: "reports", label: "Reports", icon: FileText },
    { id: "settings", label: "Keke details", icon: Settings },
  ];

  const totals = useMemo(() => {
    const received = transactions.filter(t => t.type === "Deposit").reduce((s, t) => s + t.amount, 0);
    const spent = transactions.filter(t => t.type === "Expense").reduce((s, t) => s + t.amount, 0);
    const transferred = transactions.filter(t => t.type === "Transfer").reduce((s, t) => s + t.amount, 0);
    const outstanding = debts.reduce((s, d) => s + Math.max(0, d.amount - d.paid), 0);
    const expectedToday = 8000;
    const todayReceived = remittances.filter(r => r.date === todayISO()).reduce((s, r) => s + r.received, 0);
    return { received, spent, transferred, cash: received - spent - transferred, outstanding, expectedToday, todayReceived };
  }, [transactions, debts, remittances]);

  const notify = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2600);
  };

  const resetTestData = () => {
    if (isOwner) return notify("Access denied.");

    setResetPhrase("");
    setResetConfirm(true);
  };

  const confirmResetTestData = async () => {
    if (isOwner) return notify("Access denied.");

    if (resetPhrase !== "RESET TEST DATA") {
      return notify("Enter the exact confirmation phrase.");
    }

    try {
      const { data, error } = await supabase.rpc("reset_keke_test_data");

      if (error) throw error;

      setResetConfirm(false);
      notify(
        `Reset successful. Deleted: ${data.transactions_deleted} transactions, ${data.debts_deleted} debts, ${data.maintenance_deleted} maintenance records and ${data.remittances_deleted} remittances.`
      );

      window.setTimeout(() => window.location.reload(), 1200);
    } catch (error) {
      notify("Could not reset test data: " + error.message);
    }
  };

  const resetForm = () => setForm({ date: todayISO(), expected: "8000", received: "", note: "", description: "", amount: "", category: "Repair", transactionCategory: "Deposit", item: "", details: "" });

  const addRemittance = async (e) => {
    e.preventDefault();

    const expected = Number(form.expected);
    const received = Number(form.received);

    if (!Number.isFinite(expected) || expected <= 0 ||
        !Number.isFinite(received) || received < 0) {
      return notify("Enter valid amounts.");
    }

    try {
      const { error } = await supabase.rpc("record_keke_remittance", {
        p_date: form.date,
        p_expected: expected,
        p_received: received,
        p_notes: form.note || "Daily remittance"
      });

      if (error) throw error;

      setModal("");
      resetForm();
      notify("Remittance saved successfully.");

      window.location.reload();
    } catch (error) {
      notify("Could not save remittance: " + error.message);
    }
  };

  const editTransaction = (transaction) => {
  if (isOwner || transaction.transactionType !== "owner_transfer") return;

  setSelectedTransaction(transaction);

  setForm({
    date: transaction.date,
    expected: "8000",
    received: "",
    note: "",
    description: transaction.description,
    amount: String(transaction.amount),
    category: "Repair",
    transactionCategory: "Owner transfer",
    item: "",
    details: ""
  });

  setModal("transaction");
};
  const addTransaction = async (e) => {
    e.preventDefault();

    const amount = Number(form.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return notify("Enter an amount greater than zero.");
    }

    const category = form.transactionCategory;
    if (!Object.hasOwn(transactionTypeByCategory, category)) {
      return notify("Select a valid transaction category.");
    }
    const type = transactionTypeByCategory[category];

    try {
      const { error } = await supabase
        .from("transactions")
        .insert({
          vehicle_id: 1,
          transaction_date: form.date,
          transaction_type: type,
          category,
          description: form.description || category,
          amount
        });

      if (error) throw error;

      setModal("");
      resetForm();
      notify("Cash transaction saved successfully.");

      window.location.reload();
    } catch (error) {
      notify("Could not save transaction: " + error.message);
    }
  };

  const updateTransaction = async (e) => {
  e.preventDefault();

  if (
    isOwner ||
    !selectedTransaction ||
    selectedTransaction.transactionType !== "owner_transfer" ||
    selectedTransaction.remittanceId ||
    selectedTransaction.maintenanceId ||
    selectedTransaction.debtId
  ) {
    return notify("This transaction cannot be edited here.");
  }

  const amount = Number(form.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    return notify("Enter an amount greater than zero.");
  }

  try {
    const { error } = await supabase
      .from("transactions")
      .update({
        transaction_date: form.date,
        description: form.description || "Owner transfer",
        amount
      })
      .eq("id", selectedTransaction.id)
      .eq("vehicle_id", 1)
      .eq("transaction_type", "owner_transfer");

    if (error) throw error;

    setModal("");
    setSelectedTransaction(null);
    resetForm();
    notify("Transaction updated successfully.");

    window.location.reload();
  } catch (error) {
    notify("Could not update transaction: " + error.message);
  }
};
  const deleteTransaction = async (transaction) => {
  if (
    isOwner ||
    transaction.transactionType !== "owner_transfer" ||
    transaction.remittanceId ||
    transaction.maintenanceId ||
    transaction.debtId
  ) {
    return notify("This transaction cannot be deleted here.");
  }

  const confirmed = window.confirm(
    "Are you sure you want to delete this owner transfer? This action cannot be undone."
  );

  if (!confirmed) return;

  try {
    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("id", transaction.id)
      .eq("vehicle_id", 1)
      .eq("transaction_type", "owner_transfer");

    if (error) throw error;

    notify("Transaction deleted successfully.");
    window.location.reload();
  } catch (error) {
    notify("Could not delete transaction: " + error.message);
  }
};
  const addMaintenance = async (e) => {
    e.preventDefault();

    const cost = Number(form.amount);

    if (!form.item.trim() || !Number.isFinite(cost) || cost < 0) {
      return notify("Enter an item and valid cost.");
    }

    const description = form.details.trim()
      ? form.item.trim() + " — " + form.details.trim()
      : form.item.trim();

    try {
      const { error } = await supabase.rpc("record_keke_maintenance", {
        p_date: form.date,
        p_type: form.item.trim(),
        p_description: description,
        p_cost: cost,
        p_category: form.category
      });

      if (error) throw error;

      setModal("");
      resetForm();
      notify("Maintenance record saved successfully.");

      window.location.reload();
    } catch (error) {
      notify("Could not save maintenance: " + error.message);
    }
  };

  const addDebtPayment = (debt) => {
    setSelectedDebt(debt);
    setRepaymentAmount("");
    setModal("debt-payment");
  };

  const saveDebtPayment = async (e) => {
    e.preventDefault();

    if (!selectedDebt) return;

    const value = Number(repaymentAmount);
    const remaining = Math.max(0, selectedDebt.amount - selectedDebt.paid);

    if (!Number.isFinite(value) || value <= 0 || value > remaining) {
      return notify("Enter a valid amount not exceeding the outstanding balance.");
    }

    try {
      const { error } = await supabase.rpc("record_keke_debt_payment", {
        p_debt_id: selectedDebt.id,
        p_amount: value
      });

      if (error) throw error;

      setModal("");
      setSelectedDebt(null);
      setRepaymentAmount("");
      notify("Debt repayment saved successfully.");
      window.location.reload();
    } catch (error) {
      notify("Could not save repayment: " + error.message);
    }
  };;;

  const filteredTransactions = transactions.filter(t =>
    (!search || `${t.description} ${t.category} ${t.type}`.toLowerCase().includes(search.toLowerCase())) &&
    (!dateFilter || t.date === dateFilter)
  );

  const openPage = (id) => { setPage(id); setMobileNav(false); setSearch(""); setDateFilter(""); };
  const title = nav.find(n => n.id === page)?.label || "Overview";

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-mark"><span style={{ fontSize: 23 }}>🛺</span></div>
          <div><strong>KEKE TRACK</strong><small>Management system</small></div>
          <button className="mobile-close icon-btn" onClick={() => setMobileNav(false)}><X size={19} /></button>
        </div>
        <div className="workspace-label">WORKSPACE</div>
        <nav className="nav-list">
          {nav.map(item => {
            const Icon = item.icon;
            return <button key={item.id} className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => openPage(item.id)}>
              <Icon size={18} /><span>{item.label}</span>
            </button>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="vehicle-mini"><div className="vehicle-icon"><span style={{ fontSize: 19 }}>🛺</span></div><div><b>My Keke Napep</b><small>Single vehicle account</small></div></div>
          <button className="nav-item logout" onClick={onSignOut}>
            <LogOut size={18} /><span>Sign out</span>
          </button>
        </div>
      </aside>

      {mobileNav && <button className="scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation" />}

      <main className="main-area">
        <header className="topbar">
          <button className="icon-btn menu-toggle" onClick={() => setMobileNav(true)} aria-label="Open navigation"><Menu size={21} /></button>
          <div className="breadcrumb"><span>KEKE TRACK</span><ChevronRight size={14} /><b>{title}</b></div>
          <div className="top-actions">
            <span className={`role-chip ${isOwner ? "owner" : ""}`}>{isOwner ? "Owner view" : "Administrator"}</span>
            {installPrompt && (
              <button className="primary-btn install-btn" onClick={handleInstallApp}>
                <Download size={16} /> Install App
              </button>
            )}
            <button className="avatar" title={profile?.full_name || (isOwner ? "Owner account" : "Administrator account")}>{(profile?.full_name || (isOwner ? "Owner" : "Administrator")).charAt(0).toUpperCase()}</button>
          </div>
        </header>

        <div className="content">
          {loadingData ? (
            <div className="data-status" role="status">Loading records from Supabase...</div>
          ) : loadError ? (
            <div className="data-status error" role="alert">Database error: {loadError}</div>
          ) : (
            null
          )}
          <div className="page-heading">
            <div><p className="eyebrow">{isOwner ? "OWNER PORTAL" : "ADMINISTRATOR WORKSPACE"}</p><h1>{page === "dashboard" ? `Good day, ${profile?.full_name || (isOwner ? "Owner" : "Administrator")}` : title}</h1><p className="subheading">{page === "dashboard" ? "Here is the latest picture of your Keke's finances." : pageDescription(page)}</p></div>
            {!isOwner && <button className="primary-btn" onClick={() => { resetForm(); setModal(page === "maintenance" ? "maintenance" : page === "transactions" ? "transaction" : "remittance"); }}><Plus size={17} />{page === "maintenance" ? "Add maintenance" : page === "transactions" ? "Add transaction" : "Record payment"}</button>}
          </div>

          {page === "dashboard" && <Dashboard totals={totals} remittances={remittances} transactions={transactions} maintenance={maintenance} debts={debts} isOwner={isOwner} onNavigate={openPage} />}
          {page === "remittances" && <Remittances rows={remittances} isOwner={isOwner} onAdd={() => { resetForm(); setModal("remittance"); }} />}
          {page === "transactions" && <Transactions rows={filteredTransactions} search={search} setSearch={setSearch} dateFilter={dateFilter} setDateFilter={setDateFilter} isOwner={isOwner} onEdit={editTransaction} onDelete={deleteTransaction} />}
          {page === "maintenance" && <Maintenance rows={maintenance} isOwner={isOwner} onAdd={() => { resetForm(); setModal("maintenance"); }} />}
          {page === "debts" && <Debts rows={debts} isOwner={isOwner} onPayment={addDebtPayment} />}
          {page === "reports" && <Reports remittances={remittances} transactions={transactions} debts={debts} totals={totals} notify={notify} />}
          {page === "settings" && <SettingsPage isOwner={isOwner} onReset={resetTestData} />}
          <footer className="footer">Keke Track <span>•</span> Financial records made clear</footer>
        </div>
      </main>

      {modal === "remittance" && !isOwner && <Modal title="Record daily remittance" onClose={() => setModal("")}>
        <form onSubmit={addRemittance} className="form-grid">
          <Field label="Date"><input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} required /></Field>
          <Field label="Expected amount (₦)"><input type="number" min="0" value={form.expected} onChange={e => setForm({ ...form, expected: e.target.value })} required /></Field>
          <Field label="Amount actually received (₦)"><input type="number" min="0" value={form.received} onChange={e => setForm({ ...form, received: e.target.value })} required placeholder="e.g. 8000" /></Field>
          <Field label="Note"><input value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} placeholder="Optional note" /></Field>
          <div className="form-actions"><button type="button" className="secondary-btn" onClick={() => setModal("")}>Cancel</button><button className="primary-btn" type="submit"><Check size={16} />Save payment</button></div>
        </form>
      </Modal>}

      {modal === "transaction" && !isOwner && <Modal
  title={selectedTransaction ? "Edit owner transfer" : "Add cash transaction"}
  onClose={() => {
    setModal("");
    setSelectedTransaction(null);
  }}
>
  <form
    onSubmit={selectedTransaction ? updateTransaction : addTransaction}
    className="form-grid"
  >
    <Field label="Date">
      <input
        type="date"
        value={form.date}
        onChange={e => setForm({ ...form, date: e.target.value })}
        required
      />
    </Field>

    <Field label="Transaction category">
      <select
        value={form.transactionCategory}
        disabled={!!selectedTransaction}
        onChange={e => setForm({ ...form, transactionCategory: e.target.value })}
      >
        <option>Deposit</option>
        <option>Withdrawal</option>
        <option>Owner transfer</option>
        <option>Other expense</option>
      </select>
    </Field>

    <Field label="Amount (₦)">
      <input
        type="number"
        min="1"
        value={form.amount}
        onChange={e => setForm({ ...form, amount: e.target.value })}
        required
      />
    </Field>

    <Field label="Description">
      <input
        value={form.description}
        onChange={e => setForm({ ...form, description: e.target.value })}
        placeholder="What was this transaction for?"
      />
    </Field>

    <p className="form-hint">
      {selectedTransaction
        ? "You can change the date, amount and description."
        : "Deposits increase cash held. Withdrawals, expenses and transfers reduce it."}
    </p>

    <div className="form-actions">
      <button
        type="button"
        className="secondary-btn"
        onClick={() => {
          setModal("");
          setSelectedTransaction(null);
          resetForm();
        }}
      >
        Cancel
      </button>
      <button className="primary-btn" type="submit">
        <Check size={16} />
        {selectedTransaction ? "Update transaction" : "Save transaction"}
      </button>
    </div>
  </form>
</Modal>}

      {modal === "maintenance" && !isOwner && <Modal title="Add repair or replacement" onClose={() => setModal("")}>
        <form onSubmit={addMaintenance} className="form-grid">
          <Field label="Date"><input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} required /></Field>
          <Field label="Record type"><select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option>Repair</option><option>Replacement</option><option>Routine service</option></select></Field>
          <Field label="Item / work done"><input value={form.item} onChange={e => setForm({ ...form, item: e.target.value })} required placeholder="e.g. Tyre, engine oil" /></Field>
          <Field label="Cost (₦)"><input type="number" min="0" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} required /></Field>
          <Field label="Details"><textarea rows="3" value={form.details} onChange={e => setForm({ ...form, details: e.target.value })} placeholder="Mechanic, parts, reason, receipt reference..." /></Field>
          <div className="form-actions"><button type="button" className="secondary-btn" onClick={() => setModal("")}>Cancel</button><button className="primary-btn" type="submit"><Check size={16} />Save record</button></div>
        </form>
      </Modal>}

      {modal === "debt-payment" && selectedDebt && !isOwner && <Modal title="Record debt repayment" onClose={() => { setModal(""); setSelectedDebt(null); setRepaymentAmount(""); }}>
        <form onSubmit={saveDebtPayment} className="form-grid">
          <Field label="Outstanding balance">
            <input type="text" value={money(Math.max(0, selectedDebt.amount - selectedDebt.paid))} readOnly />
          </Field>
          <Field label="Amount received (₦)">
            <input
              type="number"
              min="1"
              max={Math.max(0, selectedDebt.amount - selectedDebt.paid)}
              step="1"
              value={repaymentAmount}
              onChange={e => setRepaymentAmount(e.target.value)}
              required
              placeholder="Enter repayment amount"
            />
          </Field>
          <p className="form-hint">Enter the amount received from the driver. The outstanding balance will update automatically.</p>
          <div className="form-actions">
            <button type="button" className="secondary-btn" onClick={() => { setModal(""); setSelectedDebt(null); setRepaymentAmount(""); }}>Cancel</button>
            <button className="primary-btn" type="submit"><Check size={16} />Record repayment</button>
          </div>
        </form>
      </Modal>}

      {resetConfirm && !isOwner && <Modal
        title="Confirm financial data reset"
        onClose={() => {
          setResetConfirm(false);
          setResetPhrase("");
        }}
      >
        <div className="form-grid">
          <div className="reset-warning">
            <strong>Warning: Permanent action</strong>
            <p>This will delete all recorded remittances, cash transactions, maintenance records and debts.</p>
            <p>Your administrator account, owner account and Keke details will remain unchanged.</p>
          </div>

          <Field label='Type RESET TEST DATA to confirm'>
            <input
              type="text"
              value={resetPhrase}
              onChange={e => setResetPhrase(e.target.value)}
              placeholder="Enter confirmation phrase"
              autoComplete="off"
            />
          </Field>

          <div className="form-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => {
                setResetConfirm(false);
                setResetPhrase("");
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="danger-btn"
              disabled={resetPhrase !== "RESET TEST DATA"}
              onClick={confirmResetTestData}
            >
              Confirm permanent reset
            </button>
          </div>
        </div>
      </Modal>}

      {toast && <div className="toast"><Check size={16} />{toast}</div>}
    </div>
  );
}

export default function App() {
  return (
    <AuthGate>
      {({ profile, onSignOut }) => (
        <DashboardApp
          role={profile.role}
          profile={profile}
          onSignOut={onSignOut}
        />
      )}
    </AuthGate>
  );
}

function pageDescription(page) {
  return ({
    remittances: "Track the daily amount expected from the driver and what was actually received.",
    transactions: "A chronological record of cash received, spending, withdrawals and owner transfers.",
    maintenance: "Keep a history of repairs, servicing and replaced parts.",
    debts: "Monitor unpaid remittances and repayments.",
    reports: "Review the financial activity and share a clear daily summary.",
    settings: "Basic information about this vehicle and the account."
  })[page] || "";
}

function StatCard({ label, value, icon: Icon, tone = "blue", hint }) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}><Icon size={19} /></div><span className="stat-label">{label}</span><strong>{value}</strong><small>{hint}</small></div>;
}

function Dashboard({ totals, remittances, transactions, maintenance, debts, isOwner, onNavigate }) {
  const latest = [...transactions].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  const todayRow = remittances.find(r => r.date === todayISO());
  return <>
    <div className="stat-grid">
      <StatCard label="Cash currently held" value={money(totals.cash)} icon={Wallet} tone="teal" hint="After recorded expenses and transfers" />
      <StatCard label="Received today" value={money(totals.todayReceived)} icon={ArrowDownLeft} tone="green" hint={`Expected: ${money(totals.expectedToday)}`} />
      <StatCard label="Outstanding debts" value={money(totals.outstanding)} icon={ClipboardList} tone="orange" hint="Unpaid balances" />
      <StatCard label="Maintenance records" value={maintenance.length} icon={Wrench} tone="purple" hint="Repairs and replacements" />
    </div>
    <div className="dashboard-grid">
      <section className="panel">
        <div className="panel-title"><div><h2>Today's remittance</h2><p>Daily driver payment overview</p></div><button className="text-btn" onClick={() => onNavigate("remittances")}>View all <ChevronRight size={15} /></button></div>
        <div className="today-payment">
          <div><span>Expected</span><strong>{money(todayRow?.expected ?? 8000)}</strong></div>
          <div><span>Received</span><strong className="green-text">{money(todayRow?.received ?? 0)}</strong></div>
          <div><span>Remaining</span><strong className="orange-text">{money(Math.max(0, (todayRow?.expected ?? 8000) - (todayRow?.received ?? 0)))}</strong></div>
        </div>
        <div className="progress-track"><div style={{ width: `${Math.min(100, ((todayRow?.received ?? 0) / (todayRow?.expected ?? 8000)) * 100)}%` }} /></div>
        <p className="muted-note">{todayRow ? `Recorded on ${prettyDate(todayRow.date)}` : "No payment has been recorded for today yet."}</p>
      </section>
      <section className="panel">
        <div className="panel-title"><div><h2>Financial summary</h2><p>All recorded transactions</p></div><Activity size={19} className="muted-icon" /></div>
        <div className="summary-row"><span><i className="dot green-dot" />Total received</span><b>{money(totals.received)}</b></div>
        <div className="summary-row"><span><i className="dot red-dot" />Expenses</span><b>{money(totals.spent)}</b></div>
        <div className="summary-row"><span><i className="dot blue-dot" />Owner transfers</span><b>{money(totals.transferred)}</b></div>
        <div className="summary-row total"><span>Cash held</span><b>{money(totals.cash)}</b></div>
      </section>
    </div>
    <section className="panel table-panel">
      <div className="panel-title"><div><h2>Recent activity</h2><p>Latest financial entries</p></div><button className="text-btn" onClick={() => onNavigate("transactions")}>Full ledger <ChevronRight size={15} /></button></div>
      <TransactionTable rows={latest} />
    </section>
    <div className="bottom-grid">
      <section className="panel mini-panel"><div className="panel-title"><div><h2>Maintenance</h2><p>Latest vehicle work</p></div><Wrench size={18} className="muted-icon" /></div>
        {maintenance.slice(0, 2).map(m => <div className="mini-row" key={m.id}><div><b>{m.item}</b><small>{prettyDate(m.date)} · {m.category}</small></div><strong>{money(m.cost)}</strong></div>)}
        {!maintenance.length && <p className="empty-text">No maintenance records yet.</p>}
      </section>
      <section className="panel mini-panel"><div className="panel-title"><div><h2>Outstanding items</h2><p>Amounts yet to be settled</p></div><ClipboardList size={18} className="muted-icon" /></div>
        {debts.filter(d => d.amount > d.paid).slice(0, 2).map(d => <div className="mini-row" key={d.id}><div><b>{d.description}</b><small>{prettyDate(d.date)}</small></div><strong className="orange-text">{money(d.amount - d.paid)}</strong></div>)}
        {!debts.some(d => d.amount > d.paid) && <p className="empty-text">No outstanding debts.</p>}
      </section>
    </div>
    {isOwner && <div className="notice"><ShieldCheck size={18} /><span>You are viewing the owner portal. Financial records are read-only in this preview.</span></div>}
  </>;
}

function TransactionTable({ rows, isOwner, onEdit, onDelete }) {
  if (!rows.length) return <div className="empty-state">No transactions found.</div>;

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Description</th>
            <th>Category</th>
            <th>Type</th>
            <th className="align-right">Amount</th>
            {!isOwner && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(t => {
            const editable =
              t.transactionType === "owner_transfer" &&
              !t.remittanceId &&
              !t.maintenanceId &&
              !t.debtId;

            return (
              <tr key={t.id}>
                <td>{prettyDate(t.date)}</td>
                <td className="strong-cell">{t.description}</td>
                <td>{t.category}</td>
                <td>
                  <span className={`type-pill ${t.type.toLowerCase()}`}>
                    {t.type}
                  </span>
                </td>
                <td className={`align-right amount ${t.type === "Deposit" ? "positive" : "negative"}`}>
                  {t.type === "Deposit" ? "+" : "−"}{money(t.amount)}
                </td>
                {!isOwner && (
  <td>
    {editable ? (
      <div style={{ display: "flex", gap: "10px" }}>
        <button
          type="button"
          className="text-btn"
          onClick={() => onEdit(t)}
        >
          Edit
        </button>

        <button
          type="button"
          className="text-btn"
          style={{ color: "#dc2626" }}
          onClick={() => onDelete(t)}
        >
          Delete
        </button>
      </div>
    ) : "—"}
  </td>
)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Remittances({ rows, isOwner, onAdd }) {
  const expected = rows.reduce((s, r) => s + r.expected, 0);
  const received = rows.reduce((s, r) => s + r.received, 0);
  return <>
    <div className="stat-grid compact-stats">
      <StatCard label="Total expected" value={money(expected)} icon={TrendingUp} tone="blue" hint="Across displayed records" />
      <StatCard label="Total received" value={money(received)} icon={ArrowDownLeft} tone="green" hint="Confirmed payments" />
      <StatCard label="Outstanding" value={money(Math.max(0, expected - received))} icon={TrendingDown} tone="orange" hint="Expected less received" />
    </div>
    <section className="panel table-panel"><div className="panel-title"><div><h2>Daily payment history</h2><p>Expected versus actual remittance</p></div>{!isOwner && <button className="primary-btn small" onClick={onAdd}><Plus size={15} />Record payment</button>}</div>
      <div className="table-wrap"><table><thead><tr><th>Date</th><th>Expected</th><th>Received</th><th>Outstanding</th><th>Status</th><th>Note</th></tr></thead><tbody>
        {rows.map(r => <tr key={r.id}><td>{prettyDate(r.date)}</td><td>{money(r.expected)}</td><td className="positive">{money(r.received)}</td><td className="amount">{money(Math.max(0, r.expected - r.received))}</td><td><Status value={r.status} /></td><td>{r.note}</td></tr>)}
      </tbody></table></div>
    </section>
  </>;
}

function Transactions({ rows, search, setSearch, dateFilter, setDateFilter, isOwner, onEdit, onDelete }) {
  return <section className="panel table-panel"><div className="toolbar">
    <div className="search-box"><Search size={17} /><input placeholder="Search description or category..." value={search} onChange={e => setSearch(e.target.value)} /></div>
    <input className="date-filter" type="date" value={dateFilter} onChange={e => setDateFilter(e.target.value)} aria-label="Filter by date" />
  </div><TransactionTable rows={rows} isOwner={isOwner} onEdit={onEdit} onDelete={onDelete} /><p className="table-footnote">{rows.length} transaction(s) shown. {isOwner ? "Read-only owner view." : "Live records from Supabase."}</p></section>;
}

function Maintenance({ rows, isOwner, onAdd }) {
  return <section className="panel table-panel"><div className="panel-title"><div><h2>Vehicle maintenance history</h2><p>Repairs, parts replacements and routine service</p></div>{!isOwner && <button className="primary-btn small" onClick={onAdd}><Plus size={15} />Add record</button>}</div>
    <div className="table-wrap"><table><thead><tr><th>Date</th><th>Item / work</th><th>Type</th><th>Details</th><th className="align-right">Cost</th><th>Status</th></tr></thead><tbody>
      {rows.map(r => <tr key={r.id}><td>{prettyDate(r.date)}</td><td className="strong-cell">{r.item}</td><td>{r.category}</td><td>{r.details || "—"}</td><td className="align-right">{money(r.cost)}</td><td><Status value={r.status} /></td></tr>)}
    </tbody></table></div>
    {!rows.length && <div className="empty-state">No maintenance records yet.</div>}
  </section>;
}

function Debts({ rows, isOwner, onPayment }) {
  const active = rows.filter(d => d.amount > d.paid);
  return <section className="panel table-panel"><div className="panel-title"><div><h2>Outstanding balances</h2><p>Unpaid remittances and other amounts owed</p></div><span className="count-pill">{active.length} active</span></div>
    <div className="table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th>Source</th><th>Original amount</th><th>Paid</th><th>Remaining</th><th>Status</th>{!isOwner && <th>Action</th>}</tr></thead><tbody>
      {rows.map(d => <tr key={d.id}><td>{prettyDate(d.date)}</td><td className="strong-cell">{d.description}</td><td>{d.source}</td><td>{money(d.amount)}</td><td>{money(d.paid)}</td><td className="amount">{money(Math.max(0, d.amount - d.paid))}</td><td><Status value={d.amount <= d.paid ? "Settled" : "Outstanding"} /></td>{!isOwner && <td>{d.amount > d.paid && <button className="text-btn" onClick={() => onPayment(d)}>Record payment</button>}</td>}</tr>)}
    </tbody></table></div>
    {!rows.length && <div className="empty-state">No debts recorded.</div>}
  </section>;
}

function Reports({ remittances, transactions, debts, totals, notify }) {
  const today = todayISO();
  const todayRemits = remittances.filter(r => r.date === today);
  const todayTx = transactions.filter(t => t.date === today);
  const expected = todayRemits.reduce((s, r) => s + r.expected, 0) || 8000;
  const todayReceived = todayTx.filter(t => t.type === "Deposit").reduce((s, t) => s + t.amount, 0);
  const todayExpenses = todayTx.filter(t => t.type === "Expense").reduce((s, t) => s + t.amount, 0);
  const todayTransfers = todayTx.filter(t => t.type === "Transfer").reduce((s, t) => s + t.amount, 0);

  const reportText = "KEKE TRACK — DAILY REPORT\nDate: " + prettyDate(today) +
    "\nExpected: " + money(expected) +
    "\nReceived: " + money(todayReceived) +
    "\nExpenses: " + money(todayExpenses) +
    "\nOwner transfers: " + money(todayTransfers) +
    "\nCash currently held: " + money(totals.cash) +
    "\nOutstanding debts: " + money(totals.outstanding);

  const createReportImage = () => new Promise((resolve, reject) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 1120;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      reject(new Error("Could not create the report image."));
      return;
    }

    ctx.fillStyle = "#eef5f5";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(55, 55, 970, 1010);

    ctx.fillStyle = "#087f83";
    ctx.fillRect(55, 55, 970, 14);

    ctx.fillStyle = "#087f83";
    ctx.fillRect(105, 115, 76, 76);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 29px Arial";
    ctx.textAlign = "center";
    ctx.fillText("KT", 143, 163);

    ctx.textAlign = "left";
    ctx.fillStyle = "#173b42";
    ctx.font = "bold 39px Arial";
    ctx.fillText("KEKE TRACK", 205, 145);

    ctx.fillStyle = "#71858a";
    ctx.font = "bold 17px Arial";
    ctx.fillText("DAILY FINANCIAL STATEMENT", 207, 177);

    ctx.fillStyle = "#087f83";
    ctx.font = "bold 23px Arial";
    ctx.fillText(prettyDate(today), 105, 260);

    const rows = [
      ["Expected remittance today", money(expected)],
      ["Money received today", money(todayReceived)],
      ["Expenses today", money(todayExpenses)],
      ["Transferred to owner today", money(todayTransfers)],
      ["Cash currently held", money(totals.cash)],
      ["Outstanding debts", money(totals.outstanding)]
    ];

    let y = 335;

    rows.forEach((item, index) => {
      if (index === 4) {
        ctx.fillStyle = "#eaf7f6";
        ctx.fillRect(85, y - 43, 910, 100);
      }

      ctx.fillStyle = "#60757a";
      ctx.font = "23px Arial";
      ctx.textAlign = "left";
      ctx.fillText(item[0], 110, y);

      ctx.fillStyle = index === 1 ? "#168653" :
        index === 5 ? "#c07825" : "#173b42";
      ctx.font = "bold 27px Arial";
      ctx.textAlign = "right";
      ctx.fillText(item[1], 965, y);

      ctx.strokeStyle = "#e7eeee";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(105, y + 35);
      ctx.lineTo(975, y + 35);
      ctx.stroke();

      y += 112;
    });

    ctx.textAlign = "left";
    ctx.fillStyle = "#71858a";
    ctx.font = "18px Arial";
    ctx.fillText("This statement reflects entries currently recorded in Keke Track.", 105, 1010);

    ctx.fillStyle = "#087f83";
    ctx.font = "bold 17px Arial";
    ctx.fillText("KEKE TRACK  •  FINANCIAL RECORDS MADE CLEAR", 105, 1045);

    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error("Could not export the report image."));
    }, "image/png");
  });

  const downloadImage = blob => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "keke-track-daily-report-" + today + ".png";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const shareReportImage = async () => {
    try {
      const blob = await createReportImage();
      const file = new File([blob], "keke-track-daily-report.png", {
        type: "image/png"
      });

      if (navigator.share && navigator.canShare &&
          navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: "Keke Track Daily Report",
          text: "Keke Track daily financial statement",
          files: [file]
        });
        notify("Report image shared successfully.");
      } else {
        downloadImage(blob);
        notify("Report image downloaded. You can attach it in WhatsApp.");
      }
    } catch (error) {
      if (error.name === "AbortError") return;

      notify("Direct sharing was unavailable. Trying image download.");
      try {
        const blob = await createReportImage();
        downloadImage(blob);
        notify("Report image downloaded.");
      } catch (downloadError) {
        notify("Could not create report image: " + downloadError.message);
      }
    }
  };

  const downloadReportImage = async () => {
    try {
      const blob = await createReportImage();
      downloadImage(blob);
      notify("Report image downloaded successfully.");
    } catch (error) {
      notify("Could not download report image: " + error.message);
    }
  };

  const shareTextReport = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: "Keke Track Daily Report",
          text: reportText
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(reportText);
        notify("Report text copied to clipboard.");
      } else {
        notify("Text sharing is unavailable on this browser.");
      }
    } catch (error) {
      if (error.name !== "AbortError") {
        notify("Could not share the text report.");
      }
    }
  };

  return <div className="report-layout">
    <section className="panel report-card">
      <div className="report-brand">
        <div className="brand-mark"><span style={{ fontSize: 23 }}>🛺</span></div>
        <div><b>KEKE TRACK</b><small>DAILY FINANCIAL STATEMENT</small></div>
      </div>
      <p className="report-date">{prettyDate(today)}</p>
      <div className="report-line"><span>Expected remittance today</span><b>{money(expected)}</b></div>
      <div className="report-line"><span>Money received today</span><b className="positive">{money(todayReceived)}</b></div>
      <div className="report-line"><span>Expenses today</span><b>{money(todayExpenses)}</b></div>
      <div className="report-line"><span>Transferred to owner today</span><b>{money(todayTransfers)}</b></div>
      <div className="report-line highlight"><span>Cash currently held</span><b>{money(totals.cash)}</b></div>
      <div className="report-line"><span>Outstanding debts</span><b className="orange-text">{money(totals.outstanding)}</b></div>
      <p className="report-disclaimer">This statement reflects entries currently recorded in Keke Track.</p>

      <button className="primary-btn full-btn" onClick={shareReportImage}>
        <ArrowLeftRight size={16} />Share report image
      </button>
      <button className="secondary-btn full-btn" onClick={downloadReportImage}>
        <Download size={16} />Download report image
      </button>
      <button className="secondary-btn full-btn" onClick={shareTextReport}>
        <FileText size={16} />Share as text
      </button>
    </section>

    <section className="panel report-help">
      <FileText size={24} />
      <h3>Daily reporting</h3>
      <p>Share the financial statement with the owner as an image or text. The report is generated from the records currently entered in the app.</p>
      <div className="notice">
        <ShieldCheck size={17} />
        <span>Before sending, check that today's cash received, expenses and transfers have all been entered correctly.</span>
      </div>
    </section>
  </div>;
}

function SettingsPage({ isOwner, onReset }) {
  return <div className="settings-grid">
    <section className="panel settings-card">
      <div className="settings-icon"><span style={{ fontSize: 23 }}>🛺</span></div>
      <h2>Vehicle information</h2>
      <p className="muted-note">Basic details for the vehicle being tracked.</p>
      <div className="setting-line"><span>Vehicle</span><b>Keke Napep</b></div>
      <div className="setting-line"><span>Daily remittance target</span><b>{money(8000)}</b></div>
      <div className="setting-line"><span>Driver access</span><b>No account</b></div>
      <div className="setting-line"><span>Record manager</span><b>Administrator</b></div>
    </section>
    <section className="panel settings-card">
      <div className="settings-icon"><UserRound size={22} /></div>
      <h2>Account access</h2>
      <p className="muted-note">The owner can review records. The administrator enters and manages them.</p>
      <div className="setting-line"><span>Current access</span><b>{isOwner ? "Owner — read only" : "Administrator"}</b></div>
      <div className="setting-line"><span>Driver portal</span><b>Not enabled</b></div>
    </section>
    {!isOwner && <section className="panel settings-card danger-zone">
      <div className="danger-heading"><ShieldCheck size={22} /><span>Administrator tools</span></div>
      <h2>Reset test data</h2>
      <p className="muted-note">Permanently clear financial records before launching Keke Track. Your administrator account, owner account, vehicle details and daily target will remain unchanged.</p>
      <button className="danger-btn" onClick={onReset}>Reset all financial test data</button>
      <p className="danger-note">This action cannot be undone. Two confirmation steps are required.</p>
    </section>}
  </div>;
}
