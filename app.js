
console.log("Expense Tracker Started!");

// =====================================================
// 1. GOOGLE CONFIGURATION
// =====================================================

const GOOGLE_CLIENT_ID =
    "495004159815-tcli0rp3gokhcdf378qki27jc5vsajil.apps.googleusercontent.com";

const GOOGLE_SCOPE =
    "openid email profile https://www.googleapis.com/auth/drive.appdata";

const CLOUD_FILE_NAME = "my-expense-tracker-data.json";

// Firebase web configuration. These identify the project; database access
// is protected by Firebase Authentication and Realtime Database rules.
const FIREBASE_CONFIG = {
    apiKey: "AIzaSyD4hHvcE0jILdczZHvbNtfktElWrBVw-FE",
    authDomain: "myexpensetracker-f59d6.firebaseapp.com",
    databaseURL: "https://myexpensetracker-f59d6-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "myexpensetracker-f59d6",
    storageBucket: "myexpensetracker-f59d6.firebasestorage.app",
    messagingSenderId: "493453686739",
    appId: "1:493453686739:web:9287db35f9fbfd64f06126"
};

let firebaseApp = null;
let firebaseAuth = null;
let firebaseDatabase = null;
let realtimeUserRef = null;
let realtimeListener = null;
let realtimeSyncTimer = null;
let realtimeSyncInProgress = false;
let realtimeSyncPending = false;
let realtimeReady = false;


// Google authentication
let googleTokenClient = null;
let googleAccessToken = null;
let tokenExpiresAt = 0;
let pendingTokenResolve = null;
let pendingTokenReject = null;

// Verified Google account
let currentUser = null;
let googleIdToken = null;

// Account-specific database
let database = null;
let currentDatabaseName = null;

// Original account that owns the existing transactions
const ORIGINAL_ACCOUNT_EMAIL = "jillellaraghunath@gmail.com";



let cloudFileId = null;
let syncInProgress = false;
let syncTimer = null;


// =====================================================
// 2. GET HTML ELEMENTS
// =====================================================

const addIncomeBtn = document.getElementById("addIncome");
const addExpenseBtn = document.getElementById("addExpense");

const transactionForm = document.getElementById("transactionForm");
const transactionFormHome = transactionForm.parentNode;
const transactionFormHomeAnchor = transactionForm.nextSibling;

function restoreTransactionForm() {
    transactionForm.classList.remove("inline-edit-form");
    transactionFormHome.insertBefore(transactionForm, transactionFormHomeAnchor);
}
const formTitle = document.getElementById("formTitle");

const cancelBtn = document.getElementById("cancelForm");
const expenseForm = document.getElementById("expenseForm");

const amountInput = document.getElementById("amount");
const categoryInput = document.getElementById("category");
const descriptionInput = document.getElementById("description");
const dateInput = document.getElementById("date");

const balanceDisplay = document.getElementById("balance");
const incomeDisplay = document.getElementById("income");
const expensesDisplay = document.getElementById("expenses");

const transactionList = document.getElementById("transactionList");
const transactionCount = document.getElementById("transactionCount");
const downloadTransactionsPdfBtn = document.getElementById("downloadTransactionsPdf");

const exportBackupBtn = document.getElementById("exportBackup");
const importBackupBtn = document.getElementById("importBackup");
const backupFileInput = document.getElementById("backupFile");

const syncGoogleDriveBtn =
    document.getElementById("syncGoogleDrive");

const syncStatus =
    document.getElementById("syncStatus");

const summaryMonthInput = document.getElementById("summaryMonth");
const monthlyIncomeDisplay = document.getElementById("monthlyIncome");
const monthlyExpensesDisplay = document.getElementById("monthlyExpenses");
const monthlySavingsDisplay = document.getElementById("monthlySavings");
const monthlySavingsRateDisplay = document.getElementById("monthlySavingsRate");
const monthlyIncomeCountDisplay = document.getElementById("monthlyIncomeCount");
const monthlyExpenseCountDisplay = document.getElementById("monthlyExpenseCount");
const monthlyHighestExpenseDisplay = document.getElementById("monthlyHighestExpense");
const monthlyAverageExpenseDisplay = document.getElementById("monthlyAverageExpense");
const categoryBreakdownList = document.getElementById("categoryBreakdownList");

const searchInput = document.getElementById("searchTransaction");
const typeFilter = document.getElementById("typeFilter");
const categoryFilter = document.getElementById("categoryFilter");
const monthFilter = document.getElementById("monthFilter");
const clearFiltersBtn = document.getElementById("clearFilters");
const toggleFiltersBtn = document.getElementById("toggleFilters");
const transactionFilters = document.getElementById("transactionFilters");

const expenseChartCanvas = document.getElementById("expenseChart");
const chartMessage = document.getElementById("chartMessage");

let transactions = [];
let currentType = "";
let editingTransactionId = null;
let expenseChart = null;


const loginScreen = document.getElementById("loginScreen");
const dashboardScreen = document.getElementById("dashboardScreen");

const googleSignInButton = document.getElementById("googleSignInButton");
const loginStatus = document.getElementById("loginStatus");

const accountEmail = document.getElementById("accountEmail");
const logoutBtn = document.getElementById("logoutBtn");
const profileLogoutBtn = document.getElementById("profileLogoutBtn");
const profileDisplayName = document.getElementById("profileDisplayName");
const profileEmail = document.getElementById("profileEmail");
const profileInitials = document.getElementById("profileInitials");
const profilePhoto = document.getElementById("profilePhoto");
const profileTransactionCount = document.getElementById("profileTransactionCount");
const profileIncomeCount = document.getElementById("profileIncomeCount");
const profileExpenseCount = document.getElementById("profileExpenseCount");
const profileNetworkStatus = document.getElementById("profileNetworkStatus");
const profileSyncStatus = document.getElementById("profileSyncStatus");

const appDialog = document.getElementById("appDialog");
const appDialogTitle = document.getElementById("appDialogTitle");
const appDialogMessage = document.getElementById("appDialogMessage");
const appDialogInput = document.getElementById("appDialogInput");
const appDialogCancel = document.getElementById("appDialogCancel");
const appDialogConfirm = document.getElementById("appDialogConfirm");
const appDialogMark = document.getElementById("appDialogMark");
let appDialogQueue = Promise.resolve();

function queueAppDialog(message, options = {}) {
    const runDialog = function() {
        return new Promise(function(resolve) {
            const kind = options.kind || "info";
            const previousFocus = document.activeElement;
            appDialogTitle.textContent = options.title || (kind === "confirm" ? "Please confirm" : kind === "prompt" ? "Enter a value" : "Notice");
            appDialogMessage.textContent = String(message ?? "");
            appDialogInput.hidden = kind !== "prompt";
            appDialogInput.value = options.defaultValue || "";
            appDialogInput.placeholder = options.placeholder || "";
            appDialogCancel.hidden = kind === "info";
            appDialogConfirm.textContent = kind === "confirm" ? (options.confirmText || "Continue") : kind === "prompt" ? "Save" : "OK";
            appDialogMark.classList.toggle("is-warning", kind === "confirm");
            appDialog.classList.toggle("is-prompt", kind === "prompt");

            let settled = false;
            function finish(value) {
                if (settled) return;
                settled = true;
                appDialogConfirm.removeEventListener("click", onConfirm);
                appDialogCancel.removeEventListener("click", onCancel);
                appDialog.removeEventListener("cancel", onNativeCancel);
                appDialogInput.onkeydown = null;
                if (appDialog.open) appDialog.close();
                appDialog.classList.remove("is-prompt");
                if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
                resolve(value);
            }
            function onConfirm() {
                finish(kind === "prompt" ? appDialogInput.value.trim() : true);
            }
            function onCancel() {
                finish(kind === "confirm" ? false : null);
            }
            function onNativeCancel(event) {
                event.preventDefault();
                onCancel();
            }
            appDialogConfirm.addEventListener("click", onConfirm);
            appDialogCancel.addEventListener("click", onCancel);
            appDialogInput.onkeydown = function(event) {
                if (kind === "prompt" && event.key === "Enter") {
                    event.preventDefault();
                    onConfirm();
                }
            };
            appDialog.addEventListener("cancel", onNativeCancel);
            appDialog.showModal();
            if (kind === "prompt") appDialogInput.focus();
            else appDialogConfirm.focus();
            if (kind === "prompt") appDialogInput.select();
        });
    };
    const queued = appDialogQueue.then(runDialog, runDialog);
    appDialogQueue = queued.catch(function() {});
    return queued;
}

function showAppDialog(message, options = {}) {
    return queueAppDialog(message, { ...options, kind: "info" });
}
function showAppConfirm(message, options = {}) {
    return queueAppDialog(message, { ...options, kind: "confirm" });
}
function showAppPrompt(message, options = {}) {
    return queueAppDialog(message, { ...options, kind: "prompt" });
}

// =====================================================
// 4. CATEGORIES
// =====================================================

const incomeCategories = [
    "Salary",
    "Business",
    "Investment"
];

const expenseCategories = ["Food (Snacks)", "Travel", "Transfer", "Shopping", "Rent", "Bills", "Entertainment", "Health", "Education", "EMI", "Loan", "Other"];

let customCategories = { income: [], expense: [] };
const ADD_CATEGORY_VALUE = "__add_custom_category__";

async function loadCustomCategories() {
    const db = await openDatabase();
    return new Promise(function(resolve, reject) {
        const tx = db.transaction(["syncMetadata"], "readonly");
        const request = tx.objectStore("syncMetadata").get("customCategories");
        request.onsuccess = function() {
            const value = request.result?.value || {};
            resolve({ income: Array.isArray(value.income) ? value.income : [],
                expense: Array.isArray(value.expense) ? value.expense : [] });
        };
        request.onerror = function() { reject(request.error); };
    });
}

async function saveCustomCategories(shouldSync = true) {
    const db = await openDatabase();
    await new Promise(function(resolve, reject) {
        const tx = db.transaction(["syncMetadata"], "readwrite");
        tx.objectStore("syncMetadata").put({ key: "customCategories", value: customCategories });
        tx.oncomplete = resolve;
        tx.onerror = function() { reject(tx.error); };
        tx.onabort = function() { reject(tx.error || new Error("Could not save categories.")); };
    });
    if (shouldSync) scheduleRealtimeSync();
}

async function addCustomCategory(type) {
    const entered = await showAppPrompt("Enter a new " + type + " category:", { title: "Add category", placeholder: "Category name" });
    if (entered === null) return "";
    const name = entered.trim().replace(/\s+/g, " ");
    if (!name) { showAppDialog("Please enter a category name."); return ""; }
    const base = type === "income" ? incomeCategories : expenseCategories;
    if ([...base, ...(customCategories[type] || [])].some(item => item.toLowerCase() === name.toLowerCase())) {
        showAppDialog("This category already exists."); return "";
    }
    customCategories[type].push(name);
    saveCustomCategories().catch(error => { console.error(error); showAppDialog("Category could not be saved."); });
    return name;
}

// =====================================================
// 5. UPDATE CATEGORIES
// =====================================================

function updateCategories(type, selectedCategory = "") {

    categoryInput.innerHTML =
        '<option value="">Select category</option>';

    const categories = type === "income"
        ? incomeCategories
        : expenseCategories;

    // Preserve older category values when editing existing transactions.
    const availableCategories = [...categories, ...(customCategories[type] || [])];
    if (selectedCategory && !availableCategories.includes(selectedCategory)) {
        availableCategories.push(selectedCategory);
    }

    availableCategories.forEach(function(category) {

        const option = document.createElement("option");
        option.value = category === "Food (Snacks)" ? "Food" : category;
        option.textContent = category;
        categoryInput.appendChild(option);

    });
    const addOption = document.createElement("option");
    addOption.value = ADD_CATEGORY_VALUE;
    addOption.textContent = "+ Add your own category";
    categoryInput.appendChild(addOption);

    if (selectedCategory) categoryInput.value = selectedCategory;
}

categoryInput.addEventListener("change", async function() {
    if (categoryInput.value !== ADD_CATEGORY_VALUE) return;
    const added = await addCustomCategory(currentType);
    updateCategories(currentType, added);
});


// =====================================================
// 6. OPEN INCOME FORM
// =====================================================

addIncomeBtn.addEventListener("click", function() {

    restoreTransactionForm();
    editingTransactionId = null;
    currentType = "income";

    formTitle.textContent = "Add Income";

    expenseForm.reset();

    updateCategories("income");

    dateInput.value = getTodayDate();

    transactionForm.classList.remove("hidden");

});


// =====================================================
// 7. OPEN EXPENSE FORM
// =====================================================

addExpenseBtn.addEventListener("click", function() {

    restoreTransactionForm();
    editingTransactionId = null;
    currentType = "expense";

    formTitle.textContent = "Add Expense";

    expenseForm.reset();

    updateCategories("expense");

    dateInput.value = getTodayDate();

    transactionForm.classList.remove("hidden");

});


// =====================================================
// 8. CLOSE FORM
// =====================================================

cancelBtn.addEventListener("click", function() {

    transactionForm.classList.add("hidden");
    restoreTransactionForm();

    expenseForm.reset();

    editingTransactionId = null;
    currentType = "";

    // Rebuild the list only after the shared form is back in its home location.
    displayTransactions();

});


// =====================================================
// 9. DATE HELPER
// =====================================================

function getTodayDate() {

    const today = new Date();

    return [
        today.getFullYear(),
        String(today.getMonth() + 1).padStart(2, "0"),
        String(today.getDate()).padStart(2, "0")
    ].join("-");

}


// =====================================================
// 10. OPEN INDEXEDDB DATABASE
// =====================================================


function openDatabase() {

    return new Promise(function(resolve, reject) {

        // A verified Google account is required.
        if (!currentUser || !currentUser.sub) {

            reject(new Error(
                "Please sign in with Google before opening the database."
            ));

            return;

        }

        // Create a separate database for each Google account.
        const databaseName =
            "MyExpenseTrackerDB_" + currentUser.sub;

        // Reuse the currently open account database.
        if (
            database &&
            currentDatabaseName === databaseName
        ) {

            resolve(database);
            return;

        }

        // Close the previous account's database if necessary.
        if (database) {

            database.close();
            database = null;
            currentDatabaseName = null;

        }

        const request = indexedDB.open(databaseName, 3);

        request.onupgradeneeded = function(event) {

            const db = event.target.result;

            if (!db.objectStoreNames.contains("transactions")) {

                db.createObjectStore("transactions", {
                    keyPath: "id"
                });

                console.log("Transactions store created.");

            }

            if (!db.objectStoreNames.contains("syncMetadata")) {

                db.createObjectStore("syncMetadata", {
                    keyPath: "key"
                });

                console.log("Sync metadata store created.");

            }

        };

        request.onsuccess = function(event) {

            database = event.target.result;
            currentDatabaseName = databaseName;

            console.log(
                "Account database connected:",
                databaseName
            );

            database.onversionchange = function() {

                database.close();
                database = null;
                currentDatabaseName = null;

            };

            resolve(database);

        };

        request.onerror = function() {

            console.error("Database error:", request.error);

            reject(request.error);

        };

        request.onblocked = function() {

            console.error(
                "Database opening blocked. Close other tabs using this app."
            );

        };

    });

}


// =====================================================
// 10A. MIGRATE ORIGINAL ACCOUNT DATA
// =====================================================

async function migrateOriginalAccountData() {

    if (
        !currentUser ||
        currentUser.email.toLowerCase() !==
        ORIGINAL_ACCOUNT_EMAIL.toLowerCase()
    ) {
        console.log("Legacy migration not required for this account.");
        return;
    }

    const newDb = await openDatabase();

    // Check whether migration has already happened.
    const migrationCompleted = await new Promise(function(resolve, reject) {

        const tx = newDb.transaction(
            ["syncMetadata"],
            "readonly"
        );

        const request = tx.objectStore("syncMetadata").get(
            "legacyMigrationV1"
        );

        request.onsuccess = function() {
            resolve(Boolean(request.result?.value));
        };

        request.onerror = function() {
            reject(request.error);
        };

    });

    if (migrationCompleted) {
        console.log("Original account data already migrated.");
        return;
    }

    // Open the original database without changing it.
    const legacyDb = await new Promise(function(resolve, reject) {

        const request = indexedDB.open("MyExpenseTrackerDB");

        request.onsuccess = function() {
            resolve(request.result);
        };

        request.onerror = function() {
            reject(request.error);
        };

    });

    try {

        // Older versions of the app may have only a transactions store.
        // If the database has no transactions store, there is no legacy data
        // to migrate; do not block sign-in or modify the original database.
        if (!legacyDb.objectStoreNames.contains("transactions")) {
            console.log("No legacy transactions store found; skipping migration.");
            await new Promise(function(resolve, reject) {
                const tx = newDb.transaction(["syncMetadata"], "readwrite");
                tx.objectStore("syncMetadata").put({
                    key: "legacyMigrationV1",
                    value: true
                });
                tx.oncomplete = resolve;
                tx.onerror = function() { reject(tx.error); };
                tx.onabort = function() { reject(tx.error || new Error("Migration marker could not be saved.")); };
            });
            return;
        }

        // Read original transactions. Deletion metadata was introduced later,
        // so treat a missing syncMetadata store as an empty deletion map.
        const legacyData = await new Promise(function(resolve, reject) {
            const hasLegacyMetadata =
                legacyDb.objectStoreNames.contains("syncMetadata");
            const storeNames = hasLegacyMetadata
                ? ["transactions", "syncMetadata"]
                : ["transactions"];
            const tx = legacyDb.transaction(storeNames, "readonly");

            const transactionRequest =
                tx.objectStore("transactions").getAll();

            let oldTransactions = [];
            let oldDeletedIds = {};

            transactionRequest.onsuccess = function() {
                oldTransactions = transactionRequest.result || [];
            };

            if (hasLegacyMetadata) {
                const metadataRequest =
                    tx.objectStore("syncMetadata").get("deletedIds");

                metadataRequest.onsuccess = function() {
                    oldDeletedIds = metadataRequest.result?.value || {};
                };
            }

            tx.oncomplete = function() {
                resolve({
                    transactions: oldTransactions,
                    deletedIds: oldDeletedIds
                });
            };

            tx.onerror = function() {
                reject(tx.error);
            };
        });

        // Copy the original data into the new account database.
        await new Promise(function(resolve, reject) {

            const tx = newDb.transaction(
                ["transactions", "syncMetadata"],
                "readwrite"
            );

            const transactionStore =
                tx.objectStore("transactions");

            const metadataStore =
                tx.objectStore("syncMetadata");

            legacyData.transactions.forEach(function(item) {
                transactionStore.put(item);
            });

            metadataStore.put({
                key: "deletedIds",
                value: legacyData.deletedIds
            });

            // Mark migration as completed in the same transaction.
            metadataStore.put({
                key: "legacyMigrationV1",
                value: true
            });

            tx.oncomplete = resolve;

            tx.onerror = function() {
                reject(tx.error);
            };

            tx.onabort = function() {
                reject(tx.error || new Error("Migration was aborted."));
            };

        });

        console.log(
            "Original transactions migrated:",
            legacyData.transactions.length
        );

    } finally {

        legacyDb.close();

    }

}

// =====================================================
// 11. READ DELETION METADATA
// =====================================================

async function getDeletedMap() {

    const db = await openDatabase();

    return new Promise(function(resolve, reject) {

        const tx = db.transaction(
            ["syncMetadata"],
            "readonly"
        );

        const request = tx.objectStore("syncMetadata").get("deletedIds");

        request.onsuccess = function() {

            resolve(request.result?.value || {});

        };

        request.onerror = function() {

            reject(request.error);

        };

    });

}


// =====================================================
// 12. SAVE DELETION METADATA
// =====================================================

async function saveDeletedMap(deletedMap) {

    const db = await openDatabase();

    return new Promise(function(resolve, reject) {

        const tx = db.transaction(
            ["syncMetadata"],
            "readwrite"
        );

        tx.objectStore("syncMetadata").put({
            key: "deletedIds",
            value: deletedMap
        });

        tx.oncomplete = resolve;

        tx.onerror = function() {
            reject(tx.error);
        };

        tx.onabort = function() {
            reject(tx.error || new Error("Metadata update aborted."));
        };

    });

}


// =====================================================
// 13. SAVE OR UPDATE TRANSACTION
// =====================================================

expenseForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const amount = Number(amountInput.value);
    const category = categoryInput.value;
    const description = descriptionInput.value.trim();
    const date = dateInput.value;

    if (!Number.isFinite(amount) || amount <= 0) {
        showAppDialog("Please enter a valid amount.");
        return;
    }

    if (!category) {
        showAppDialog("Please select a category.");
        return;
    }

    if (currentType !== "income" && currentType !== "expense") {
        showAppDialog("Please select Income or Expense.");
        return;
    }

    if (!date) {
        showAppDialog("Please select a date.");
        return;
    }

    const now = Date.now();

    const existingTransaction = transactions.find(function(item) {
        return item.id === editingTransactionId;
    });

    const transaction = {

        id: editingTransactionId !== null
            ? editingTransactionId
            : now * 1000 + Math.floor(Math.random() * 1000),

        type: currentType,
        amount: amount,
        category: category,
        description: description,
        date: date,

        createdAt: existingTransaction?.createdAt || now,
        updatedAt: now

    };

    try {

        const db = await openDatabase();

        const tx = db.transaction(
            ["transactions", "syncMetadata"],
            "readwrite"
        );

        tx.objectStore("transactions").put(transaction);

        const metadataStore = tx.objectStore("syncMetadata");

        const metadataRequest = metadataStore.get("deletedIds");

        metadataRequest.onsuccess = function() {

            const deletedMap = metadataRequest.result?.value || {};

            delete deletedMap[String(transaction.id)];

            metadataStore.put({
                key: "deletedIds",
                value: deletedMap
            });

        };

        tx.oncomplete = function() {

            console.log("Transaction saved successfully.");

            editingTransactionId = null;
            currentType = "";

            expenseForm.reset();

            transactionForm.classList.add("hidden");
            restoreTransactionForm();

            loadTransactions();

            scheduleCloudSync();

        };

        tx.onerror = function() {

            console.error("Save failed:", tx.error);

            showAppDialog("Unable to save transaction.");

        };

        tx.onabort = function() {

            showAppDialog("Transaction was not saved.");

        };

    } catch(error) {

        console.error("Save error:", error);

        showAppDialog("Unable to save transaction.");

    }

});


// =====================================================
// 14. LOAD TRANSACTIONS
// =====================================================

async function loadTransactions() {

    try {

        const db = await openDatabase();

        const tx = db.transaction(
            ["transactions"],
            "readonly"
        );

        const request = tx.objectStore("transactions").getAll();

        request.onsuccess = function() {

            transactions = request.result;

            console.log("Transactions loaded successfully.");

            updateDashboard();

        };

        request.onerror = function() {

            console.error("Loading failed:", request.error);

        };

    } catch(error) {

        console.error("Database loading error:", error);

    }

}


// =====================================================
// 15. UPDATE DASHBOARD
// =====================================================

function updateDashboard() {

    let totalIncome = 0;
    let totalExpenses = 0;

    transactions.forEach(function(transaction) {

        if (transaction.type === "income") {

            totalIncome += getSafeAmount(transaction.amount);

        } else if (transaction.type === "expense") {

            totalExpenses += getSafeAmount(transaction.amount);

        }

    });

    const balance = totalIncome - totalExpenses;

    balanceDisplay.textContent = formatCurrency(balance);
    incomeDisplay.textContent = formatCurrency(totalIncome);
    expensesDisplay.textContent = formatCurrency(totalExpenses);

    updateMonthlySummary();
    updateCategoryFilter();
    displayTransactions();
    updateExpenseChart();
    updateProfileOverview();

}

function updateProfileOverview() {
    if (!profileTransactionCount) return;

    profileTransactionCount.textContent = String(transactions.length);
    profileIncomeCount.textContent = String(transactions.filter(item => item.type === "income").length);
    profileExpenseCount.textContent = String(transactions.filter(item => item.type === "expense").length);

    profileNetworkStatus.textContent = navigator.onLine ? "Connected" : "Offline";
    profileNetworkStatus.classList.toggle("profile-status-active", navigator.onLine);
    profileNetworkStatus.classList.toggle("profile-status-warning", !navigator.onLine);

    profileSyncStatus.textContent = realtimeReady
        ? "Connected · Automatic"
        : "Waiting for connection";
    profileSyncStatus.classList.toggle("profile-status-active", realtimeReady);
    profileSyncStatus.classList.toggle("profile-status-warning", !realtimeReady);

    if (currentUser) {
        const displayName = currentUser.name || currentUser.given_name ||
            (currentUser.email ? currentUser.email.split("@")[0] : "Your Account");
        profileDisplayName.textContent = displayName;
        profileEmail.textContent = currentUser.email || "Google account";

        const initials = displayName.trim().split(/\s+/)
            .slice(0, 2).map(part => part.charAt(0).toUpperCase()).join("") || "U";
        profileInitials.textContent = initials;

        const photoUrl = currentUser.picture || currentUser.photoURL || "";
        if (photoUrl && /^https:\/\//i.test(photoUrl)) {
            profilePhoto.src = photoUrl;
            profilePhoto.hidden = false;
            profileInitials.hidden = true;
            profilePhoto.onerror = function() {
                profilePhoto.hidden = true;
                profileInitials.hidden = false;
            };
        } else {
            profilePhoto.removeAttribute("src");
            profilePhoto.hidden = true;
            profileInitials.hidden = false;
        }
    }
}


// =====================================================
// 16. MONTHLY SUMMARY
// =====================================================

function updateMonthlySummary() {
    const selectedMonth = summaryMonthInput.value;
    const monthTransactions = transactions.filter(function(transaction) {
        return typeof transaction.date === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(transaction.date) &&
            (transaction.date || "").startsWith(selectedMonth);
    });

    const incomeTransactions = monthTransactions.filter(item => item.type === "income");
    const expenseTransactions = monthTransactions.filter(item => item.type === "expense");
    const monthlyIncome = incomeTransactions.reduce((sum, item) => sum + getSafeAmount(item.amount), 0);
    const monthlyExpenses = expenseTransactions.reduce((sum, item) => sum + getSafeAmount(item.amount), 0);
    const monthlySavings = monthlyIncome - monthlyExpenses;
    const savingsRate = monthlyIncome > 0 ? (monthlySavings / monthlyIncome) * 100 : 0;
    const expenseAmounts = expenseTransactions.map(item => getSafeAmount(item.amount));
    const highestExpense = expenseAmounts.length ? Math.max(...expenseAmounts) : 0;
    const averageExpense = expenseAmounts.length
        ? monthlyExpenses / expenseAmounts.length
        : 0;

    monthlyIncomeDisplay.textContent = formatCurrency(monthlyIncome);
    monthlyExpensesDisplay.textContent = formatCurrency(monthlyExpenses);
    monthlySavingsDisplay.textContent = formatCurrency(monthlySavings);
    monthlySavingsRateDisplay.textContent = monthlyIncome > 0
        ? savingsRate.toFixed(1) + "%"
        : "—";
    monthlyIncomeCountDisplay.textContent = String(incomeTransactions.length);
    monthlyExpenseCountDisplay.textContent = String(expenseTransactions.length);
    monthlyHighestExpenseDisplay.textContent = formatCurrency(highestExpense);
    monthlyAverageExpenseDisplay.textContent = formatCurrency(averageExpense);

    // Keep the savings figure readable when spending exceeds income.
    monthlySavingsDisplay.classList.toggle("negative-value", monthlySavings < 0);
    updateCategoryBreakdown(expenseTransactions, monthlyExpenses);
}

function updateCategoryBreakdown(expenseTransactions, monthlyExpenses) {
    if (!categoryBreakdownList) return;

    const totals = {};
    expenseTransactions.forEach(function(item) {
        const category = item.category || "Uncategorized";
        totals[category] = (totals[category] || 0) + getSafeAmount(item.amount);
    });

    const categories = Object.entries(totals).sort((a, b) => b[1] - a[1]);
    if (!categories.length) {
        categoryBreakdownList.innerHTML =
            '<p class="summary-empty-note">No expenses recorded for this month.</p>';
        return;
    }

    categoryBreakdownList.innerHTML = categories.map(function(entry) {
        const percentage = monthlyExpenses > 0 ? (entry[1] / monthlyExpenses) * 100 : 0;
        return '<div class="category-breakdown-row">' +
            '<div class="category-breakdown-top"><span>' + escapeHTML(entry[0]) +
            '</span><strong>' + formatCurrency(entry[1]) + '</strong></div>' +
            '<div class="category-progress-track"><span style="width:' +
            Math.min(100, Math.max(0, percentage)).toFixed(1) + '%"></span></div>' +
            '<small>' + percentage.toFixed(1) + '% of monthly expenses</small>' +
            '</div>';
    }).join("");
}


// =====================================================
// 17. CURRENCY FORMAT
// =====================================================

function getSafeAmount(value) {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : 0;
}

function formatCurrency(amount) {

    return new Intl.NumberFormat("en-IN", {

        style: "currency",
        currency: "INR"

    }).format(amount);

}


// =====================================================
// 18. CATEGORY FILTER
// =====================================================

function updateCategoryFilter() {

    const selectedCategory = categoryFilter.value;

    const categories = [...new Set(

        transactions.map(function(transaction) {
            return transaction.category || "";
        }).filter(Boolean)

    )].sort();

    categoryFilter.innerHTML =
        '<option value="all">All Categories</option>';

    categories.forEach(function(category) {

        const option = document.createElement("option");

        option.value = category;
        option.textContent = category;

        categoryFilter.appendChild(option);

    });

    if (categories.includes(selectedCategory)) {

        categoryFilter.value = selectedCategory;

    }

}


// =====================================================
// 19. DISPLAY TRANSACTIONS
// =====================================================

function displayTransactions() {

    // A background refresh must not destroy the card containing the active editor.
    if (
        editingTransactionId !== null &&
        transactionForm.classList.contains("inline-edit-form")
    ) {
        return;
    }

    transactionList.innerHTML = "";

    const searchText = searchInput.value.toLowerCase().trim();

    const selectedType = typeFilter.value;
    const selectedCategory = categoryFilter.value;
    const selectedMonth = monthFilter.value;

    const filteredTransactions = transactions.filter(function(transaction) {

        const matchesSearch =
            (transaction.category || "").toLowerCase().includes(searchText) ||
            (transaction.description || "").toLowerCase().includes(searchText);

        const matchesType =
            selectedType === "all" ||
            transaction.type === selectedType;

        const matchesCategory =
            selectedCategory === "all" ||
            (transaction.category || "") === selectedCategory;

        const matchesMonth =
            selectedMonth === "" ||
            (transaction.date || "").startsWith(selectedMonth);

        return (
            matchesSearch &&
            matchesType &&
            matchesCategory &&
            matchesMonth
        );

    });

    transactionCount.textContent =
        filteredTransactions.length + " of " +
        transactions.length + " records";

    if (filteredTransactions.length === 0) {

        transactionList.innerHTML = `
            <div class="empty-state">
                <p>No matching transactions found.</p>
                <span>Try changing or clearing your filters.</span>
            </div>
        `;

        return;

    }

    const sortedTransactions = [...filteredTransactions].sort(function(a, b) {
        return b.id - a.id;
    });

    sortedTransactions.forEach(function(transaction) {

        const item = document.createElement("div");

        item.className = "transaction-item";

        const isIncome = transaction.type === "income";

        const sign = isIncome ? "+" : "-";
        const color = isIncome ? "green" : "red";

        item.innerHTML = `
            <div class="swipe-action-bg" aria-hidden="true">
                <div class="swipe-delete-hint"><svg class="swipe-hint-icon" viewBox="0 0 24 24"><path d="M3 6h18m-2 0-1 14H6L5 6m4 0V4h6v2"/></svg><span>Delete</span><b>→</b></div>
                <div class="swipe-edit-hint"><b>←</b><svg class="swipe-hint-icon" viewBox="0 0 24 24"><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4z"/></svg><span>Edit</span></div>
            </div>
            <div class="transaction-card-content">
            <div class="transaction-details">

                <strong>${escapeHTML(transaction.category)}</strong>

                <p>${escapeHTML(transaction.description || "No description")}</p>

                <small>${escapeHTML(transaction.date)}</small>

            </div>

            <div class="transaction-right">

                <strong style="color: ${color}">
                    ${sign}${formatCurrency(getSafeAmount(transaction.amount))}
                </strong>

                <div class="transaction-actions">

                    <button class="edit-btn" type="button" aria-label="Edit transaction" title="Edit transaction">
                        <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16l-1 4z"/></svg>
                    </button>

                    <button class="delete-btn" type="button" aria-label="Delete transaction" title="Delete transaction">
                        <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18m-2 0-1 14H6L5 6m4 0V4h6v2m-5 4v6m4-6v6"/></svg>
                    </button>

                </div>

            </div>
            </div>
        `;

        transactionList.appendChild(item);


        // DELETE TRANSACTION

        const deleteBtn = item.querySelector(".delete-btn");

        deleteBtn.addEventListener("click", async function() {

            const deleteDialog = document.getElementById("deleteConfirmDialog");
            const deleteDialogMessage = document.getElementById("deleteDialogMessage");
            const cancelDeleteBtn = document.getElementById("cancelDeleteBtn");
            const confirmDeleteBtn = document.getElementById("confirmDeleteBtn");

            deleteDialogMessage.textContent =
                "Delete " + transaction.category + " (" +
                formatCurrency(getSafeAmount(transaction.amount)) +
                ")? This action cannot be undone.";

            const confirmDelete = await new Promise(function(resolve) {
                function finishDialog(shouldDelete) {
                    deleteDialog.close();
                    resolve(shouldDelete);
                }

                cancelDeleteBtn.onclick = function() { finishDialog(false); };
                confirmDeleteBtn.onclick = function() { finishDialog(true); };
                deleteDialog.oncancel = function(event) {
                    event.preventDefault();
                    finishDialog(false);
                };
                deleteDialog.showModal();
            });

            if (!confirmDelete) return;

            try {

                const db = await openDatabase();

                const tx = db.transaction(
                    ["transactions", "syncMetadata"],
                    "readwrite"
                );

                tx.objectStore("transactions").delete(transaction.id);

                const metadataStore = tx.objectStore("syncMetadata");

                const metadataRequest = metadataStore.get("deletedIds");

                metadataRequest.onsuccess = function() {

                    const deletedMap = metadataRequest.result?.value || {};

                    deletedMap[String(transaction.id)] = Date.now();

                    metadataStore.put({
                        key: "deletedIds",
                        value: deletedMap
                    });

                };

                tx.oncomplete = function() {

                    console.log("Transaction deleted:", transaction.id);

                    loadTransactions();

                    scheduleCloudSync();

                };

                tx.onerror = function() {

                    showAppDialog("Unable to delete transaction.");

                };

            } catch(error) {

                console.error("Delete error:", error);

                showAppDialog("Something went wrong while deleting.");

            }

        });


        // EDIT TRANSACTION

        const editBtn = item.querySelector(".edit-btn");

        editBtn.addEventListener("click", function() {

            editingTransactionId = transaction.id;

            currentType = transaction.type;

            formTitle.textContent = "Edit Transaction";

            updateCategories(transaction.type, transaction.category);

            amountInput.value = transaction.amount;
            categoryInput.value = transaction.category;
            descriptionInput.value = transaction.description || "";
            dateInput.value = transaction.date;

            item.appendChild(transactionForm);
            transactionForm.classList.add("inline-edit-form");
            transactionForm.classList.remove("hidden");

        });

        // Swipe right to delete, swipe left to edit.
        const swipeContent = item.querySelector(".transaction-card-content");
        let swipeStartX = 0;
        let swipeStartY = 0;
        let swipeCurrentX = 0;
        let swipeActive = false;
        let swipeDirectionLocked = false;

        item.addEventListener("pointerdown", function(event) {
            if (event.target.closest("button, input, select, textarea, a")) return;
            swipeStartX = event.clientX;
            swipeStartY = event.clientY;
            swipeCurrentX = event.clientX;
            swipeActive = true;
            swipeDirectionLocked = false;
            item.classList.add("swiping");
            item.setPointerCapture(event.pointerId);
        });

        item.addEventListener("pointermove", function(event) {
            if (!swipeActive) return;
            const deltaX = event.clientX - swipeStartX;
            const deltaY = event.clientY - swipeStartY;

            if (!swipeDirectionLocked) {
                if (Math.abs(deltaY) > 12 && Math.abs(deltaY) > Math.abs(deltaX)) {
                    swipeActive = false;
                    item.classList.remove("swiping", "swipe-delete-active", "swipe-edit-active");
                    swipeContent.style.transform = "";
                    return;
                }
                if (Math.abs(deltaX) > 10) swipeDirectionLocked = true;
            }

            if (swipeDirectionLocked) {
                event.preventDefault();
                swipeCurrentX = event.clientX;
                item.classList.toggle("swipe-delete-active", deltaX > 12);
                item.classList.toggle("swipe-edit-active", deltaX < -12);
                swipeContent.style.transform = "translateX(" + Math.max(-120, Math.min(120, deltaX)) + "px)";
            }
        });

        function finishTransactionSwipe() {
            if (!swipeActive) return;
            swipeActive = false;
            item.classList.remove("swiping", "swipe-delete-active", "swipe-edit-active");
            const distance = swipeCurrentX - swipeStartX;
            swipeContent.style.transform = "";

            if (distance >= 80) {
                deleteBtn.click();
            } else if (distance <= -80) {
                editBtn.click();
            }
        }

        item.addEventListener("pointerup", finishTransactionSwipe);
        item.addEventListener("pointercancel", function() {
            swipeActive = false;
            item.classList.remove("swiping", "swipe-delete-active", "swipe-edit-active");
            swipeContent.style.transform = "";
        });

    });

}


// =====================================================
// 20. EXPENSE PIE CHART
// =====================================================

function updateExpenseChart() {

    if (typeof Chart === "undefined") {

        chartMessage.textContent =
            "Chart library could not load. Check your internet connection.";

        return;

    }

    const selectedMonth = summaryMonthInput.value;

    const categoryTotals = {};

    transactions.forEach(function(transaction) {

        if (
            transaction.type === "expense" &&
            (transaction.date || "").startsWith(selectedMonth)
        ) {

            const category = transaction.category || "Uncategorized";

            if (!categoryTotals[category]) {
                categoryTotals[category] = 0;
            }

            categoryTotals[category] += getSafeAmount(transaction.amount);

        }

    });

    const sortedCategories = Object.entries(categoryTotals)
        .sort(function(a, b) { return b[1] - a[1]; });
    const labels = sortedCategories.map(function(entry) { return entry[0]; });
    const values = sortedCategories.map(function(entry) { return entry[1]; });

    if (labels.length === 0) {

        if (expenseChart) {
            expenseChart.destroy();
            expenseChart = null;
        }

        chartMessage.textContent =
            "No expenses recorded for this month.";

        return;

    }

    chartMessage.textContent = "";

    const chartColors = [
        "#3B82F6",
        "#EF4444",
        "#10B981",
        "#F59E0B",
        "#8B5CF6",
        "#EC4899",
        "#14B8A6",
        "#F97316",
        "#6366F1"
    ];

    if (expenseChart) {
        expenseChart.destroy();
    }

    expenseChart = new Chart(expenseChartCanvas, {

        type: "pie",

        data: {

            labels: labels,

            datasets: [{

                data: values,
                backgroundColor: chartColors.slice(0, labels.length),
                borderWidth: 2,
                borderColor: "#ffffff"

            }]

        },

        options: {

            responsive: true,
            maintainAspectRatio: false,

            plugins: {

                legend: {
                    position: "bottom"
                },

                tooltip: {

                    callbacks: {

                        label: function(context) {

                            const value = context.parsed;

                            const total = context.dataset.data.reduce(
                                function(sum, amount) {
                                    return sum + amount;
                                },
                                0
                            );

                            const percentage =
                                ((value / total) * 100).toFixed(1);

                            return (
                                context.label +
                                ": " +
                                formatCurrency(value) +
                                " (" +
                                percentage +
                                "%)"
                            );

                        }

                    }

                }

            }

        }

    });

}


// =====================================================
// 21. ESCAPE HTML
// =====================================================

function escapeHTML(value) {

    return String(value).replace(/[&<>"']/g, function(character) {

        const entities = {

            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"

        };

        return entities[character];

    });

}


// =====================================================
// 22. FILTER EVENTS
// =====================================================


// Expand/collapse transaction filters on demand.
toggleFiltersBtn.addEventListener("click", function() {
    const isOpening = transactionFilters.hidden;
    transactionFilters.hidden = !isOpening;
    toggleFiltersBtn.classList.toggle("active", isOpening);
    toggleFiltersBtn.setAttribute("aria-expanded", String(isOpening));
    toggleFiltersBtn.setAttribute(
        "aria-label",
        isOpening ? "Close transaction filters" : "Open transaction filters"
    );
});
searchInput.addEventListener("input", displayTransactions);
typeFilter.addEventListener("change", displayTransactions);
categoryFilter.addEventListener("change", displayTransactions);
monthFilter.addEventListener("change", displayTransactions);

clearFiltersBtn.addEventListener("click", function() {

    searchInput.value = "";
    typeFilter.value = "all";
    categoryFilter.value = "all";
    monthFilter.value = "";

    displayTransactions();

});

summaryMonthInput.addEventListener("change", function() {
    updateMonthlySummary();
    updateExpenseChart();
});


// =====================================================
// 23. SET DEFAULT MONTH AND DATE
// =====================================================

const today = new Date();

const currentMonth =
    today.getFullYear() + "-" +
    String(today.getMonth() + 1).padStart(2, "0");

summaryMonthInput.value = currentMonth;
dateInput.value = getTodayDate();


// =====================================================
// TRANSACTION PDF EXPORT
// =====================================================

function downloadTransactionsPDF() {
    if (!transactions.length) {
        showAppDialog("There are no transactions to download.");
        return;
    }

    if (!window.jspdf || !window.jspdf.jsPDF) {
        showAppDialog("PDF generator is not available. Please check your internet connection and try again.");
        return;
    }

    const searchText = searchInput.value.toLowerCase().trim();
    const selectedType = typeFilter.value;
    const selectedCategory = categoryFilter.value;
    const selectedMonth = monthFilter.value;

    const reportTransactions = transactions
        .filter(function(transaction) {
            return (
                (transaction.category || "").toLowerCase().includes(searchText) ||
                (transaction.description || "").toLowerCase().includes(searchText)
            ) &&
            (selectedType === "all" || transaction.type === selectedType) &&
            (selectedCategory === "all" || transaction.category === selectedCategory) &&
            (!selectedMonth || (transaction.date || "").startsWith(selectedMonth));
        })
        .sort(function(a, b) {
            return (a.date || "").localeCompare(b.date || "") || Number(a.id) - Number(b.id);
        });

    if (!reportTransactions.length) {
        showAppDialog("No transactions match the selected filters.");
        return;
    }

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    if (typeof pdf.autoTable !== "function") {
        showAppDialog("The PDF table component could not load. Please refresh the page and try again.");
        return;
    }
    const pageWidth = pdf.internal.pageSize.getWidth();
    const incomeTotal = reportTransactions
        .filter(item => item.type === "income")
        .reduce((sum, item) => sum + getSafeAmount(item.amount), 0);
    const expenseTotal = reportTransactions
        .filter(item => item.type === "expense")
        .reduce((sum, item) => sum + getSafeAmount(item.amount), 0);
    const money = value => "INR " + Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
    const readableDate = value => {
        if (!value) return "-";
        const date = new Date(value + "T00:00:00");
        return Number.isNaN(date.getTime())
            ? value
            : date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
    };

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(20);
    pdf.setTextColor(31, 41, 55);
    pdf.text("My Expense Tracker", 14, 18);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(107, 114, 128);
    pdf.text("Transaction Report", 14, 25);
    pdf.text("Generated: " + new Date().toLocaleString("en-IN"), 14, 32);
    if (currentUser && currentUser.email) {
        pdf.text("Account: " + currentUser.email, 14, 39);
    }

    pdf.setDrawColor(229, 231, 235);
    pdf.line(14, 44, pageWidth - 14, 44);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(21, 128, 61);
    pdf.text("Total Income: " + money(incomeTotal), 14, 53);
    pdf.setTextColor(185, 28, 28);
    pdf.text("Total Expenses: " + money(expenseTotal), 14, 60);
    pdf.setTextColor(31, 41, 55);
    pdf.text("Net Balance: " + money(incomeTotal - expenseTotal), 14, 67);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    pdf.setTextColor(107, 114, 128);
    pdf.text("Transactions included: " + reportTransactions.length, 14, 74);

    const rows = reportTransactions.map(function(item, index) {
        return [
            String(index + 1),
            readableDate(item.date),
            item.type === "income" ? "Income" : "Expense",
            String(item.category || "-"),
            String(item.description || "-"),
            money(item.amount)
        ];
    });

    pdf.autoTable({
        startY: 80,
        head: [["No.", "Date", "Type", "Category", "Description", "Amount"]],
        body: rows,
        theme: "grid",
        margin: { left: 14, right: 14, bottom: 18 },
        styles: {
            font: "helvetica",
            fontSize: 8,
            cellPadding: 2.5,
            overflow: "linebreak",
            textColor: [55, 65, 81],
            lineColor: [229, 231, 235],
            lineWidth: 0.15
        },
        headStyles: {
            fillColor: [31, 41, 55],
            textColor: [255, 255, 255],
            fontStyle: "bold"
        },
        columnStyles: {
            0: { cellWidth: 9, halign: "center" },
            1: { cellWidth: 23 },
            2: { cellWidth: 19 },
            3: { cellWidth: 27 },
            4: { cellWidth: "auto" },
            5: { cellWidth: 30, halign: "right" }
        },
        didDrawPage: function() {
            const pageCount = pdf.internal.getNumberOfPages();
            pdf.setFontSize(8);
            pdf.setTextColor(150, 150, 150);
            pdf.text(
                "My Expense Tracker  |  Page " + pdf.internal.getCurrentPageInfo().pageNumber + " of " + pageCount,
                pageWidth / 2,
                pdf.internal.pageSize.getHeight() - 8,
                { align: "center" }
            );
        }
    });

    const today = getTodayDate();
    pdf.save("My-Expense-Transactions-" + today + ".pdf");
}

downloadTransactionsPdfBtn.addEventListener("click", downloadTransactionsPDF);


// =====================================================
// 24. BACKUP - EXPORT
// =====================================================

async function exportBackup() {
    try {
        if (!currentUser || !currentUser.sub) {
            throw new Error("Please sign in before creating a backup.");
        }

        const categories = await loadCustomCategories();
        const deletedIds = await getDeletedMap();
        if (transactions.length === 0 &&
            categories.income.length === 0 &&
            categories.expense.length === 0) {
            await showAppDialog("There is no transaction or custom-category data to back up.");
            return;
        }

        const backup = {
            format: "my-expense-tracker-backup",
            version: 2,
            exportedAt: new Date().toISOString(),
            account: {
                uid: currentUser.sub,
                email: currentUser.email || ""
            },
            transactions: transactions,
            customCategories: categories,
            deletedIds: deletedIds
        };

        const blob = new Blob([JSON.stringify(backup, null, 4)], {
            type: "application/json"
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `expense-backup-${getTodayDate()}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(function() { URL.revokeObjectURL(url); }, 1000);

        await showAppDialog("Backup downloaded. This file contains private financial information; keep it somewhere safe.");
    } catch (error) {
        console.error("Backup export failed:", error);
        await showAppDialog("Unable to create backup: " + error.message);
    }
}

exportBackupBtn.addEventListener("click", exportBackup);


// =====================================================
// 25. BACKUP - IMPORT
// =====================================================

importBackupBtn.addEventListener("click", function() {
    backupFileInput.click();
});

function isValidBackupDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(value + "T00:00:00.000Z");
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validateBackupTransactions(items) {
    if (!Array.isArray(items)) throw new Error("The backup does not contain a valid transaction list.");
    const seenIds = new Set();

    for (const item of items) {
        if (!item || !Number.isSafeInteger(item.id) ||
            (item.type !== "income" && item.type !== "expense") ||
            typeof item.amount !== "number" || !Number.isFinite(item.amount) || item.amount <= 0 ||
            typeof item.category !== "string" || !item.category.trim() ||
            !isValidBackupDate(item.date) ||
            (item.description !== undefined && typeof item.description !== "string")) {
            throw new Error("The backup contains invalid transaction data. Nothing was restored.");
        }
        if (seenIds.has(item.id)) throw new Error("The backup contains duplicate transaction IDs. Nothing was restored.");
        seenIds.add(item.id);
    }
}

function validateBackupCategories(value) {
    const result = { income: [], expense: [] };
    if (value == null) return result;
    if (typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid custom-category data.");

    ["income", "expense"].forEach(function(type) {
        const list = value[type] === undefined ? [] : value[type];
        if (!Array.isArray(list) || !list.every(name =>
            typeof name === "string" && name.trim().length > 0 && name.length <= 60
        )) throw new Error("Invalid " + type + " categories in backup.");

        const seen = new Set();
        result[type] = list.map(name => name.trim().replace(/\s+/g, " ")).filter(name => {
            const key = name.toLowerCase();
            if (seen.has(key)) return false;
            seen.add(key);
            return true;
        });
    });
    return result;
}

backupFileInput.addEventListener("change", async function() {
    const file = backupFileInput.files && backupFileInput.files[0];
    if (!file) return;

    try {
        if (!currentUser || !currentUser.sub) throw new Error("Please sign in before restoring a backup.");
        if (file.size > 10 * 1024 * 1024) throw new Error("Backup file must be smaller than 10 MB.");

        const parsed = JSON.parse(await file.text());
        const legacyFormat = Array.isArray(parsed);
        const backup = legacyFormat ? {
            transactions: parsed,
            customCategories: {},
            deletedIds: {},
            account: null
        } : parsed;

        if (!legacyFormat && (!backup || backup.format !== "my-expense-tracker-backup" ||
            backup.version !== 2 || !Array.isArray(backup.transactions))) {
            throw new Error("Unsupported backup format or version.");
        }

        validateBackupTransactions(backup.transactions);
        const backupCategories = validateBackupCategories(backup.customCategories);
        const backupDeletedIds = backup.account?.uid === currentUser.sub ? (backup.deletedIds || {}) : {}; // Deletion markers belong to their original account.
        if (typeof backupDeletedIds !== "object" || Array.isArray(backupDeletedIds)) {
            throw new Error("Invalid deletion metadata in backup.");
        }

        const backupEmail = typeof backup.account?.email === "string" ? backup.account.email : "";
        const backupUid = typeof backup.account?.uid === "string" ? backup.account.uid : "";
        const mismatch = Boolean((backupUid && backupUid !== currentUser.sub) ||
            (backupEmail && currentUser.email && backupEmail.toLowerCase() !== currentUser.email.toLowerCase()));

        const currentIds = new Set(transactions.map(item => item.id));
        const overwriteCount = backup.transactions.filter(item => currentIds.has(item.id)).length;
        const identityWarning = mismatch
            ? "\n\nWarning: This backup belongs to a different Google account (" + (backupEmail || "unknown account") + "). Its data will be copied into the currently signed-in account."
            : backup.account
                ? "\n\nBackup account: " + (backupEmail || "same account")
                : "\n\nThis is an older backup without account identity information.";

        const confirmed = await showAppConfirm(
            "Restore " + backup.transactions.length + " transactions?" + identityWarning +
            "\n\nThis merges records: matching transaction IDs will be replaced, and other existing records will remain. " +
            overwriteCount + " current records will be replaced. Custom categories will be merged. " +
            "\n\nDownload a fresh backup first if you may need to undo this.",
            { title: "Confirm backup restore", confirmText: "Restore backup" }
        );
        if (!confirmed) return;

        const db = await openDatabase();
        await new Promise(function(resolve, reject) {
            const tx = db.transaction(["transactions", "syncMetadata"], "readwrite");
            const store = tx.objectStore("transactions");
            const metadata = tx.objectStore("syncMetadata");
            const deletedRequest = metadata.get("deletedIds");
            const categoriesRequest = metadata.get("customCategories");
            let deletedReady = false;
            let categoriesReady = false;

            function applyRestore() {
                if (!deletedReady || !categoriesReady) return;

                const deletedMap = Object.assign({}, deletedRequest.result?.value || {}, backupDeletedIds);
                const now = Date.now();
                backup.transactions.forEach(function(item) {
                    store.put({
                        ...item,
                        createdAt: Number.isFinite(item.createdAt) ? item.createdAt : now,
                        updatedAt: now
                    });
                    delete deletedMap[String(item.id)];
                });

                const existing = categoriesRequest.result?.value || {};
                const merged = { income: [], expense: [] };
                ["income", "expense"].forEach(function(type) {
                    const combined = [
                        ...(Array.isArray(existing[type]) ? existing[type] : []),
                        ...backupCategories[type]
                    ];
                    const seen = new Set();
                    merged[type] = combined.filter(name => {
                        if (typeof name !== "string" || !name.trim()) return false;
                        const key = name.trim().toLowerCase();
                        if (seen.has(key)) return false;
                        seen.add(key);
                        return true;
                    });
                });

                metadata.put({ key: "deletedIds", value: deletedMap });
                metadata.put({ key: "customCategories", value: merged });
            }

            deletedRequest.onsuccess = function() { deletedReady = true; applyRestore(); };
            categoriesRequest.onsuccess = function() { categoriesReady = true; applyRestore(); };
            deletedRequest.onerror = categoriesRequest.onerror = function() {
                try { tx.abort(); } catch (_) {}
                reject(tx.error || new Error("Could not read backup metadata."));
            };
            tx.oncomplete = resolve;
            tx.onerror = function() { reject(tx.error || new Error("Restore failed.")); };
            tx.onabort = function() { reject(tx.error || new Error("Restore was cancelled.")); };
        });

        customCategories = await loadCustomCategories();
        await loadTransactions();
        updateCategories(currentType || "expense");
        scheduleRealtimeSync();
        await showAppDialog("Backup restored. Matching transaction IDs were replaced, other records were kept, and custom categories were merged.");
    } catch (error) {
        console.error("Backup restore failed:", error);
        await showAppDialog("Restore failed: " + error.message);
    } finally {
        backupFileInput.value = "";
    }
});


// FIREBASE INITIALIZATION AND REALTIME SYNCHRONIZATION
// =====================================================

async function initializeFirebaseServices() {
    if (firebaseAuth && firebaseDatabase) return;

    if (!window.firebase) {
        throw new Error("Firebase SDK did not load. Check your internet connection.");
    }

    firebaseApp = firebase.apps.length
        ? firebase.app()
        : firebase.initializeApp(FIREBASE_CONFIG);

    firebaseAuth = firebaseApp.auth();
    firebaseDatabase = firebaseApp.database();

    await firebaseAuth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
}

function waitForInitialFirebaseAuthState() {
    return new Promise(function(resolve) {
        if (!firebaseAuth) {
            resolve(null);
            return;
        }

        let unsubscribe = null;
        const timeout = setTimeout(function() {
            if (unsubscribe) unsubscribe();
            resolve(firebaseAuth.currentUser || null);
        }, 8000);

        unsubscribe = firebaseAuth.onAuthStateChanged(function(user) {
            clearTimeout(timeout);
            if (unsubscribe) unsubscribe();
            resolve(user || null);
        }, function(error) {
            clearTimeout(timeout);
            console.error("Firebase auth state error:", error);
            resolve(firebaseAuth.currentUser || null);
        });
    });
}

async function signIntoFirebaseWithGoogle(idToken) {
    await initializeFirebaseServices();

    const credential = firebase.auth.GoogleAuthProvider.credential(idToken);
    const result = await firebaseAuth.signInWithCredential(credential);
    const firebaseUser = result.user;

    const googleProvider = firebaseUser.providerData.find(function(provider) {
        return provider.providerId === "google.com";
    });

    if (!googleProvider || googleProvider.uid !== currentUser.sub) {
        await firebaseAuth.signOut();
        throw new Error("Firebase Google account does not match the signed-in Expense Tracker account.");
    }

    return firebaseUser;
}

async function readLocalRealtimeData() {
    const db = await openDatabase();

    const localTransactions = await new Promise(function(resolve, reject) {
        const tx = db.transaction(["transactions"], "readonly");
        const request = tx.objectStore("transactions").getAll();
        request.onsuccess = function() { resolve(request.result || []); };
        request.onerror = function() { reject(request.error); };
    });

    return {
        transactions: localTransactions,
        deletedIds: await getDeletedMap(),
        customCategories: await loadCustomCategories()
    };
}

function realtimeDataToMap(items) {
    const result = {};
    (items || []).forEach(function(item) {
        result[String(item.id)] = item;
    });
    return result;
}

function mergeRealtimeRecord(currentData, localData) {
    const cloud = currentData || {};
    const cloudTransactions = Object.values(cloud.transactions || {});
    const merged = mergeTransactions(
        localData.transactions,
        cloudTransactions,
        localData.deletedIds || {},
        cloud.deletedIds || {}
    );

    const cloudCategories = cloud.customCategories || {};
    const localCategories = localData.customCategories || {};
    const mergedCategories = { income: [], expense: [] };
    ["income", "expense"].forEach(function(type) {
        mergedCategories[type] = [...new Set([
            ...(Array.isArray(cloudCategories[type]) ? cloudCategories[type] : []),
            ...(Array.isArray(localCategories[type]) ? localCategories[type] : [])
        ])];
    });

    return {
        transactions: realtimeDataToMap(merged.transactions),
        deletedIds: merged.deletedIds,
        customCategories: mergedCategories,
        updatedAt: Date.now()
    };
}

async function initializeRealtimeSync() {
    if (!firebaseAuth || !firebaseAuth.currentUser || !currentUser || !currentUser.sub) {
        throw new Error("Firebase authentication is not available for this account.");
    }

    const googleProvider = firebaseAuth.currentUser.providerData.find(function(provider) {
        return provider.providerId === "google.com";
    });

    if (!googleProvider || googleProvider.uid !== currentUser.sub) {
        throw new Error("Firebase account does not match the current Google account. Sign out and sign in again.");
    }

    stopRealtimeSync();

    const uid = firebaseAuth.currentUser.uid;
    const userRef = firebaseDatabase.ref("users/" + uid);
    realtimeUserRef = userRef;

    // Merge this device's existing IndexedDB records with data already
    // uploaded by another device before listening for future changes.
    const localData = await readLocalRealtimeData();
    await userRef.transaction(function(currentData) {
        return mergeRealtimeRecord(currentData, localData);
    });

    if (!firebaseAuth.currentUser || firebaseAuth.currentUser.uid !== uid ||
        realtimeUserRef !== userRef) {
        return;
    }

    realtimeListener = async function(snapshot) {
        if (!currentUser || !firebaseAuth || !firebaseAuth.currentUser ||
            firebaseAuth.currentUser.uid !== uid) {
            return;
        }

        try {
            const remoteData = snapshot.val() || {};
            const local = await readLocalRealtimeData();
            const merged = mergeTransactions(
                local.transactions,
                Object.values(remoteData.transactions || {}),
                local.deletedIds || {},
                remoteData.deletedIds || {}
            );

            const remoteCategories = remoteData.customCategories || {};
            customCategories = { income: [], expense: [] };
            ["income", "expense"].forEach(function(type) {
                customCategories[type] = [...new Set([
                    ...(local.customCategories?.[type] || []),
                    ...(remoteCategories[type] || [])
                ])];
            });
            // Applying a remote snapshot must not schedule another cloud write.
            // Otherwise each Firebase value event can trigger an endless sync loop.
            await saveCustomCategories(false);
            await saveMergedData(merged);
            transactions = merged.transactions;
            updateDashboard();
            setSyncStatus("Realtime sync connected. Changes sync automatically across your devices.");
        } catch (error) {
            console.error("Realtime update could not be applied:", error);
            setSyncStatus("Realtime update failed: " + error.message);
        }
    };

    realtimeUserRef.on("value", realtimeListener, function(error) {
        console.error("Firebase realtime listener failed:", error);
        setSyncStatus("Realtime sync error: " + error.message);
    });

    realtimeReady = true;
    console.log("Firebase realtime synchronization connected.");
}

function stopRealtimeSync() {
    clearTimeout(realtimeSyncTimer);
    realtimeSyncTimer = null;

    if (realtimeUserRef && realtimeListener) {
        realtimeUserRef.off("value", realtimeListener);
    }

    realtimeUserRef = null;
    realtimeListener = null;
    realtimeSyncPending = false;
    realtimeReady = false;
}

async function runRealtimeSync() {
    if (!realtimeReady || !realtimeUserRef || realtimeSyncInProgress ||
        !currentUser || !navigator.onLine) {
        return;
    }

    const targetRef = realtimeUserRef;
    const targetUid = firebaseAuth && firebaseAuth.currentUser
        ? firebaseAuth.currentUser.uid
        : null;

    realtimeSyncInProgress = true;
    realtimeSyncPending = false;

    try {
        const localData = await readLocalRealtimeData();

        // Prevent an in-flight write from one account being sent after logout
        // or an account switch.
        if (!targetRef || targetRef !== realtimeUserRef ||
            !firebaseAuth || !firebaseAuth.currentUser ||
            firebaseAuth.currentUser.uid !== targetUid) {
            return;
        }

        await targetRef.transaction(function(currentData) {
            return mergeRealtimeRecord(currentData, localData);
        });
    } catch (error) {
        console.error("Firebase realtime write failed:", error);
        setSyncStatus("Realtime sync failed: " + error.message);
    } finally {
        realtimeSyncInProgress = false;
        if (realtimeSyncPending) {
            scheduleRealtimeSync();
        }
    }
}

function scheduleRealtimeSync() {
    if (!realtimeReady || !navigator.onLine) return;

    realtimeSyncPending = true;
    clearTimeout(realtimeSyncTimer);
    realtimeSyncTimer = setTimeout(function() {
        if (!realtimeSyncInProgress) {
            runRealtimeSync();
        }
    }, 400);
}


// =====================================================
// 26. GOOGLE IDENTITY SERVICES LOADER
// =====================================================


function waitForGoogleLibrary() {

    return new Promise(function(resolve, reject) {

        function checkGoogleLibrary() {

            return (
                window.google &&
                window.google.accounts &&
                window.google.accounts.id &&
                window.google.accounts.oauth2
            );

        }

        if (checkGoogleLibrary()) {

            resolve();
            return;

        }

        const googleScript = document.querySelector(
            'script[src="https://accounts.google.com/gsi/client"]'
        );

        if (!googleScript) {

            reject(new Error(
                "Google Identity Services script not found."
            ));

            return;

        }

        let finished = false;

        const timeout = setTimeout(function() {

            if (finished) return;

            finished = true;

            reject(new Error(
                "Google library did not load. Check your internet connection."
            ));

        }, 15000);

        googleScript.addEventListener("load", function() {

            if (finished) return;

            if (checkGoogleLibrary()) {

                finished = true;
                clearTimeout(timeout);
                resolve();

            }

        }, { once: true });

        googleScript.addEventListener("error", function() {

            if (finished) return;

            finished = true;
            clearTimeout(timeout);

            reject(new Error(
                "Unable to load Google Identity Services."
            ));

        }, { once: true });

    });

}


 // =====================================================
 // 26A. GOOGLE SIGN-IN AND ACCOUNT VERIFICATION
 // =====================================================

async function handleGoogleCredential(response) {
    loginStatus.textContent = "Verifying your Google account...";

    try {
        const verificationResponse = await fetch("/api/verify-google", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ credential: response.credential })
        });
        const verificationData = await verificationResponse.json();
        if (!verificationResponse.ok || !verificationData.success) {
            throw new Error(verificationData.message || "Google account verification failed.");
        }

        currentUser = verificationData.user;
        googleIdToken = null;
        googleAccessToken = null;
        tokenExpiresAt = 0;
        cloudFileId = null;

        let firebaseConnectionMessage = "";
        try {
            await signIntoFirebaseWithGoogle(response.credential);
            await openDatabase();
            await migrateOriginalAccountData();
            await loadTransactions();
            customCategories = await loadCustomCategories();
            await initializeRealtimeSync();
        } catch (firebaseError) {
            console.error("Firebase realtime connection could not be established:", firebaseError);
            firebaseConnectionMessage = " Firebase realtime is not connected: " + firebaseError.message;
            // Preserve the existing local login and records if Firebase needs setup.
            await openDatabase();
            await migrateOriginalAccountData();
            await loadTransactions();
            customCategories = await loadCustomCategories();
        }

        accountEmail.textContent = currentUser.email;
        document.getElementById("publicLanding").classList.add("hidden");
        loginScreen.classList.add("hidden");
        dashboardScreen.classList.remove("hidden");
        syncGoogleDriveBtn.disabled = false;
        loginStatus.textContent = "";
        setSyncStatus(firebaseConnectionMessage
            ? "Signed in. Changes are saved locally." + firebaseConnectionMessage
            : "Realtime sync connected. Changes sync automatically across your devices.");
        console.log("Signed in successfully.");
    } catch (error) {
        console.error("Google sign-in error:", error);
        currentUser = null;
        googleIdToken = null;
        googleAccessToken = null;
        tokenExpiresAt = 0;
        cloudFileId = null;
        if (database) {
            database.close();
            database = null;
            currentDatabaseName = null;
        }
        document.getElementById("publicLanding").classList.add("hidden");
        loginScreen.classList.remove("hidden");
        dashboardScreen.classList.add("hidden");
        loginStatus.textContent = error.message;
    }
}

// Initialize the Google sign-in button.
async function initializeGoogleSignIn() {

    try {

        await waitForGoogleLibrary();

        google.accounts.id.initialize({

            client_id: GOOGLE_CLIENT_ID,

            callback: handleGoogleCredential,

            auto_select: false

        });

        // Use only the manual Google button. Drive authorization is requested separately by Sync Now.
        google.accounts.id.renderButton(googleSignInButton, {
            theme: "filled_black",
            size: "large",
            shape: "rectangular",
            text: "signin_with",
            width: 300
        });

        loginStatus.textContent = "Sign in with your Google account.";

        console.log("Google sign-in initialized.");

    } catch(error) {

        console.error("Google sign-in initialization failed:", error);

        loginStatus.textContent = error.message;

    }

}

// =====================================================
// 26B. GOOGLE LOGOUT
// =====================================================

async function logoutUser() {

    // Do not allow an account switch while cloud data is being written.
    if (syncInProgress) {
        showAppDialog(
            "Google Drive synchronization is still running. " +
            "Please wait for it to finish before logging out."
        );
        return;
    }

    const confirmLogout = await showAppConfirm("Are you sure you want to log out?", { title: "Log out?" });

    if (!confirmLogout) {
        return;
    }

    // Stop Firebase listeners and clear the persisted Firebase account session.
    stopRealtimeSync();
    if (firebaseAuth) {
        try {
            await firebaseAuth.signOut();
        } catch (firebaseSignOutError) {
            console.error("Firebase sign-out failed:", firebaseSignOutError);
        }
    }

    // Revoke the server-managed login session. (Cookie is HttpOnly.)
    fetch("/api/session", { method: "DELETE" }).catch(function(error) {
        console.error("Unable to clear server session:", error);
    });

    // Stop pending automatic synchronization.
    clearTimeout(syncTimer);
    syncTimer = null;

    // Clear Google authentication tokens from memory.
    googleIdToken = null;
    googleAccessToken = null;
    tokenExpiresAt = 0;

    googleTokenClient = null;
    pendingTokenResolve = null;
    pendingTokenReject = null;

    // Clear current account information.
    currentUser = null;
    cloudFileId = null;

    // Close the current account database.
    if (database) {
        database.close();
        database = null;
    }

    currentDatabaseName = null;

    // Clear dashboard data from memory.
    transactions = [];

    // Reset account information.
    accountEmail.textContent = "";

    // Return to the public landing page after logout.
    dashboardScreen.classList.add("hidden");
    loginScreen.classList.add("hidden");
    document.getElementById("publicLanding").classList.remove("hidden");

    // Disable sync until another account signs in.
    syncGoogleDriveBtn.disabled = true;

    // Clear the Google sign-in selection.
    if (
        window.google &&
        window.google.accounts &&
        window.google.accounts.id
    ) {
        google.accounts.id.disableAutoSelect();
    }

    googleSignInButton.replaceChildren();
    loginStatus.textContent = "You have been logged out.";
    await initializeGoogleSignIn();

    console.log("User logged out successfully.");

}


// Logout button event.
logoutBtn.addEventListener("click", logoutUser);
profileLogoutBtn.addEventListener("click", logoutUser);
document.getElementById("profileExportBackup").addEventListener("click", function() {
    exportBackupBtn.click();
});
document.getElementById("profileImportBackup").addEventListener("click", function() {
    importBackupBtn.click();
});

// Profile dropdown menu: account details, backup, restore and logout.
const profileMenuBtn = document.getElementById("profileMenuBtn");
const profileDropdown = document.getElementById("profileDropdown");

profileMenuBtn.addEventListener("click", function(event) {
    event.stopPropagation();
    const isOpening = profileDropdown.classList.contains("hidden");
    profileDropdown.classList.toggle("hidden");
    profileMenuBtn.setAttribute("aria-expanded", String(isOpening));
});

document.addEventListener("click", function(event) {
    // The mobile Profile tab is a second trigger for this same dropdown.
    // Do not let the outside-click handler immediately close it.
    if (event.target.closest("#mobileBottomNav .profile-nav-item")) {
        return;
    }

    if (!profileDropdown.contains(event.target) && !profileMenuBtn.contains(event.target)) {
        profileDropdown.classList.add("hidden");
        profileMenuBtn.setAttribute("aria-expanded", "false");
        document.body.classList.remove("mobile-profile-open");
        const mobileProfileTab = document.querySelector("#mobileBottomNav .profile-nav-item");
        if (mobileProfileTab) mobileProfileTab.classList.remove("active");
    }
});

document.addEventListener("keydown", function(event) {
    if (event.key === "Escape") {
        profileDropdown.classList.add("hidden");
        profileMenuBtn.setAttribute("aria-expanded", "false");
    }
});

profileDropdown.addEventListener("click", function(event) {
    if (event.target.closest("button")) {
        profileDropdown.classList.add("hidden");
        profileMenuBtn.setAttribute("aria-expanded", "false");
    }
});



// =====================================================
// 27. GOOGLE AUTHORIZATION
// =====================================================

async function requestGoogleAccessToken(promptValue) {

    await waitForGoogleLibrary();

    return new Promise(function(resolve, reject) {

        pendingTokenResolve = resolve;
        pendingTokenReject = reject;

        if (!googleTokenClient) {

            googleTokenClient =
                google.accounts.oauth2.initTokenClient({

                    client_id: GOOGLE_CLIENT_ID,

                    scope: GOOGLE_SCOPE,

                    callback: function(response) {

                        if (response.error) {

                            googleAccessToken = null;
                            tokenExpiresAt = 0;

                            const error = new Error(
                                response.error_description ||
                                response.error
                            );

                            if (pendingTokenReject) {
                                pendingTokenReject(error);
                            }

                            pendingTokenResolve = null;
                            pendingTokenReject = null;

                            return;

                        }

                        googleAccessToken = response.access_token;

                        tokenExpiresAt =
                            Date.now() +
                            (Number(response.expires_in || 3600) * 1000);

                        if (pendingTokenResolve) {
                            pendingTokenResolve(googleAccessToken);
                        }

                        pendingTokenResolve = null;
                        pendingTokenReject = null;

                    }

                });

        }

        googleTokenClient.requestAccessToken({

            prompt: promptValue || ""

        });

    });

}


// =====================================================
// 28. CHECK ACCESS TOKEN
// =====================================================

async function getValidGoogleToken(interactive) {

    if (!currentUser || !currentUser.sub) {

        throw new Error("Please sign in again.");

    }

    let token;

    if (
        googleAccessToken &&
        Date.now() < tokenExpiresAt - 60000
    ) {

        token = googleAccessToken;

    } else {

        if (!interactive) {

            throw new Error(
                "Google authorization expired. Click Sync Now to reconnect."
            );

        }

        token = await requestGoogleAccessToken("");

    }

    // Verify that the Drive token belongs to the signed-in user.
    const response = await fetch(
        "https://www.googleapis.com/oauth2/v3/userinfo",
        {
            headers: {
                Authorization: "Bearer " + token
            }
        }
    );

    if (!response.ok) {

        googleAccessToken = null;
        tokenExpiresAt = 0;

        throw new Error(
            "Unable to verify your Google Drive account. Please reconnect."
        );

    }

    const driveUser = await response.json();

    if (driveUser.sub !== currentUser.sub) {

        googleAccessToken = null;
        tokenExpiresAt = 0;

        throw new Error(
            "Google Drive account mismatch. Please sign in again."
        );

    }

    return token;

}
// =====================================================
// 29. GOOGLE DRIVE API REQUEST
// =====================================================

async function googleDriveRequest(url, options = {}, interactive = false) {

    const token = await getValidGoogleToken(interactive);

    const headers = new Headers(options.headers || {});

    headers.set("Authorization", "Bearer " + token);

    const response = await fetch(url, {
        ...options,
        headers: headers
    });

    if (response.status === 401) {

        googleAccessToken = null;
        tokenExpiresAt = 0;

        throw new Error(
            "Google authorization expired. Click Sync Now and reconnect."
        );

    }

    if (!response.ok) {

        const errorText = await response.text();

        throw new Error(
            "Google Drive API error (" +
            response.status +
            "): " +
            errorText
        );

    }

    return response;

}


// =====================================================
// 30. FIND CLOUD DATA FILE
// =====================================================

async function findCloudFile() {

    const query =
        "name = '" + CLOUD_FILE_NAME +
        "' and 'appDataFolder' in parents and trashed = false";

    const url =
        "https://www.googleapis.com/drive/v3/files" +
        "?spaces=appDataFolder" +
        "&q=" + encodeURIComponent(query) +
        "&fields=files(id,name,modifiedTime)";

    const response = await googleDriveRequest(url);

    const result = await response.json();

    if (result.files && result.files.length > 0) {

        cloudFileId = result.files[0].id;

        return cloudFileId;

    }

    cloudFileId = null;

    return null;

}


// =====================================================
// 31. READ CLOUD DATA
// =====================================================

async function readCloudData() {

    const fileId = await findCloudFile();

    if (!fileId) {

        return {
            version: 1,
            transactions: [],
            deletedIds: {}
        };

    }

    const url =
        "https://www.googleapis.com/drive/v3/files/" +
        encodeURIComponent(fileId) +
        "?alt=media";

    const response = await googleDriveRequest(url);

    const cloudData = await response.json();

    if (
        !cloudData ||
        !Array.isArray(cloudData.transactions) ||
        typeof cloudData.deletedIds !== "object" ||
        cloudData.deletedIds === null ||
        Array.isArray(cloudData.deletedIds)
    ) {

        throw new Error("Cloud backup format is invalid.");

    }

    return cloudData;

}


// =====================================================
// 32. WRITE CLOUD DATA - CORRECTED
// =====================================================

async function writeCloudData(cloudData) {

    // CASE 1: UPDATE AN EXISTING CLOUD FILE.
    // Do not send the parents field in an update request.

    if (cloudFileId) {

        const updateUrl =
            "https://www.googleapis.com/upload/drive/v3/files/" +
            encodeURIComponent(cloudFileId) +
            "?uploadType=media";

        await googleDriveRequest(updateUrl, {

            method: "PATCH",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify(cloudData)

        });

        console.log("Existing Google Drive file updated.");

        return;

    }

    // CASE 2: CREATE A NEW CLOUD FILE.
    // The appDataFolder parent is set only during creation.

    const metadata = {

        name: CLOUD_FILE_NAME,

        mimeType: "application/json",

        parents: ["appDataFolder"]

    };

    const boundary = "expense_tracker_boundary";

    const body =
        "--" + boundary + "\r\n" +
        "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
        JSON.stringify(metadata) + "\r\n" +

        "--" + boundary + "\r\n" +
        "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
        JSON.stringify(cloudData) + "\r\n" +

        "--" + boundary + "--";

    const createUrl =
        "https://www.googleapis.com/upload/drive/v3/files" +
        "?uploadType=multipart";

    const response = await googleDriveRequest(createUrl, {

        method: "POST",

        headers: {

            "Content-Type":
                "multipart/related; boundary=" + boundary

        },

        body: body

    });

    const result = await response.json();

    if (!result.id) {

        throw new Error("Google Drive did not return a file ID.");

    }

    cloudFileId = result.id;

    console.log("New Google Drive file created:", cloudFileId);

}


// =====================================================
// 33. MERGE LOCAL AND CLOUD TRANSACTIONS
// =====================================================

function mergeTransactions(localList, cloudList, localDeleted, cloudDeleted) {

    const merged = new Map();

    localList.forEach(function(item) {

        merged.set(String(item.id), item);

    });

    cloudList.forEach(function(item) {

        const id = String(item.id);

        const localItem = merged.get(id);

        if (!localItem) {

            merged.set(id, item);

        } else {

            const localTime = Number(localItem.updatedAt || 0);
            const cloudTime = Number(item.updatedAt || 0);

            if (cloudTime > localTime) {

                merged.set(id, item);

            }

        }

    });

    const deletedMap = {
        ...cloudDeleted,
        ...localDeleted
    };

    Object.keys(localDeleted).forEach(function(id) {

        deletedMap[id] = Math.max(
            Number(localDeleted[id] || 0),
            Number(cloudDeleted[id] || 0)
        );

    });

    Object.keys(cloudDeleted).forEach(function(id) {

        deletedMap[id] = Math.max(
            Number(localDeleted[id] || 0),
            Number(cloudDeleted[id] || 0)
        );

    });

    Object.keys(deletedMap).forEach(function(id) {

        const item = merged.get(id);

        if (!item) return;

        const deletedAt = Number(deletedMap[id] || 0);
        const updatedAt = Number(item.updatedAt || 0);

        if (deletedAt >= updatedAt) {

            merged.delete(id);

        } else {

            delete deletedMap[id];

        }

    });

    return {

        transactions: Array.from(merged.values()),

        deletedIds: deletedMap

    };

}


// =====================================================
// 34. SAVE MERGED DATA TO INDEXEDDB
// =====================================================

async function saveMergedData(mergedData) {

    const db = await openDatabase();

    return new Promise(function(resolve, reject) {

        const tx = db.transaction(
            ["transactions", "syncMetadata"],
            "readwrite"
        );

        const transactionStore = tx.objectStore("transactions");

        const metadataStore = tx.objectStore("syncMetadata");

        const getAllRequest = transactionStore.getAll();

        getAllRequest.onsuccess = function() {

            const existing = getAllRequest.result;

            const mergedIds = new Set(
                mergedData.transactions.map(function(item) {
                    return String(item.id);
                })
            );

            existing.forEach(function(item) {

                if (!mergedIds.has(String(item.id))) {

                    transactionStore.delete(item.id);

                }

            });

            mergedData.transactions.forEach(function(item) {

                transactionStore.put(item);

            });

            metadataStore.put({

                key: "deletedIds",

                value: mergedData.deletedIds

            });

        };

        tx.oncomplete = resolve;

        tx.onerror = function() {
            reject(tx.error);
        };

        tx.onabort = function() {
            reject(tx.error || new Error("Cloud merge was aborted."));
        };

    });

}


// =====================================================
// 35. GOOGLE DRIVE SYNC
// =====================================================

async function syncWithGoogleDrive(interactive = false) {

if (!currentUser || !currentUser.sub) {

    setSyncStatus("Please sign in before synchronizing.");

    return;

}

    if (syncInProgress) {

        return;

    }

    if (!navigator.onLine) {

        setSyncStatus("Offline. Changes are saved on this device.");

        return;

    }

    syncInProgress = true;

    syncGoogleDriveBtn.disabled = true;

    setSyncStatus("Synchronizing with Google Drive...");

    try {

        if (interactive) {

            await getValidGoogleToken(true);

        } else {

            await getValidGoogleToken(false);

        }

        const db = await openDatabase();

        const localData = await new Promise(function(resolve, reject) {

            const tx = db.transaction(
                ["transactions"],
                "readonly"
            );

            const request =
                tx.objectStore("transactions").getAll();

            request.onsuccess = function() {
                resolve(request.result);
            };

            request.onerror = function() {
                reject(request.error);
            };

        });

        const localDeleted = await getDeletedMap();

        const cloudData = await readCloudData();

        const mergedData = mergeTransactions(
            localData,
            cloudData.transactions,
            localDeleted,
            cloudData.deletedIds
        );

        await saveMergedData(mergedData);

        transactions = mergedData.transactions;

        updateDashboard();

        await writeCloudData({

            version: 1,

            updatedAt: Date.now(),

            transactions: mergedData.transactions,

            deletedIds: mergedData.deletedIds

        });

        scheduleRealtimeSync();

        setSyncStatus(
            "Synced successfully at " +
            new Date().toLocaleTimeString()
        );

        console.log("Google Drive synchronization completed.");

    } catch(error) {

        console.error("Google Drive sync error:", error);

        setSyncStatus("Sync failed: " + error.message);

        if (
            error.message.includes("authorization") ||
            error.message.includes("Authorization")
        ) {

            googleAccessToken = null;
            tokenExpiresAt = 0;

        }

    } finally {

        syncInProgress = false;

        // Keep synchronization disabled after logout.
        syncGoogleDriveBtn.disabled = !(
            currentUser && currentUser.sub
        );

    }

}


// =====================================================
// 36. SYNC STATUS
// =====================================================

function setSyncStatus(message) {

    syncStatus.textContent = message;
    if (profileSyncStatus) {
        profileSyncStatus.textContent = message;
        profileSyncStatus.classList.toggle("profile-status-warning",
            /failed|offline|not connected|could not/i.test(message));
        profileSyncStatus.classList.toggle("profile-status-active",
            /connected|successfully/i.test(message));
    }

    console.log("Sync status:", message);

}


// =====================================================
// 37. AUTOMATIC CLOUD SYNC
// =====================================================

function scheduleCloudSync() {

    // Firebase handles event-driven cross-device synchronization.
    scheduleRealtimeSync();

    if (!googleAccessToken) {

        return;

    }

    if (Date.now() >= tokenExpiresAt - 60000) {

        setSyncStatus(
            "Changes saved locally. Click Sync Now to reconnect."
        );

        return;

    }

    if (!navigator.onLine) {

        setSyncStatus(
            "Offline. Changes will sync when you reconnect."
        );

        return;

    }

    clearTimeout(syncTimer);

    syncTimer = setTimeout(function() {

        syncWithGoogleDrive(false);

    }, 1500);

}



// =====================================================
// 38. CONNECT GOOGLE DRIVE BUTTON
// =====================================================

// Google Drive authorization is handled during sign-in.

// =====================================================
// 39. SYNC NOW BUTTON
// =====================================================

syncGoogleDriveBtn.addEventListener("click", async function() {

    await syncWithGoogleDrive(true);

});


// =====================================================
// 40. NETWORK STATUS
// =====================================================

window.addEventListener("online", function() {

    updateProfileOverview();
    setSyncStatus("Internet restored. Preparing synchronization...");

    if (realtimeReady) {
        scheduleRealtimeSync();
    }

    if (googleAccessToken) {

        scheduleCloudSync();

    } else {

        setSyncStatus(
            "Internet restored. Click Sync Now to reconnect."
        );

    }

});

window.addEventListener("offline", function() {

    updateProfileOverview();
    setSyncStatus(
        "You are offline. Transactions will remain saved on this device."
    );

});


// =====================================================
// MOBILE BOTTOM NAVIGATION
// =====================================================
(function setupMobileNavigation() {
    const nav = document.getElementById("mobileBottomNav");
    if (!nav || !window.matchMedia("(max-width: 700px)").matches) return;

    const viewSections = {
        home: ["homeBalanceSection", "homeActionsSection"],
        transactions: ["transactionsSection"],
        summary: ["summaryMonthSection", "summaryChartSection"],
        profile: ["profileSection"]
    };

    function setMobileView(view) {
        Object.values(viewSections).flat().forEach(function(id) {
            const element = document.getElementById(id);
            if (element) element.classList.add("mobile-view-hidden");
        });

        if (viewSections[view]) {
            viewSections[view].forEach(function(id) {
                const element = document.getElementById(id);
                if (element) element.classList.remove("mobile-view-hidden");
            });
        }

        nav.querySelectorAll(".mobile-nav-item").forEach(function(button) {
            const active = button.dataset.view === view;
            button.classList.toggle("active", active);
            if (active) button.setAttribute("aria-current", "page");
            else button.removeAttribute("aria-current");
        });

        if (view !== "profile") {
            document.body.classList.remove("mobile-profile-open");
            const dropdown = document.getElementById("profileDropdown");
            if (dropdown) dropdown.classList.add("hidden");
            const profileButton = document.getElementById("profileMenuBtn");
            if (profileButton) profileButton.setAttribute("aria-expanded", "false");
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
    }

    nav.addEventListener("click", function(event) {
        const button = event.target.closest(".mobile-nav-item");
        if (!button) return;
        const view = button.dataset.view;

        setMobileView(view);
        if (view === "profile") updateProfileOverview();
    });

    document.addEventListener("click", function(event) {
        if (!document.body.classList.contains("mobile-profile-open")) return;
        if (event.target.closest("#mobileBottomNav") || event.target.closest("#profileDropdown")) return;
        document.body.classList.remove("mobile-profile-open");
        const dropdown = document.getElementById("profileDropdown");
        if (dropdown) dropdown.classList.add("hidden");
        const profileButton = document.getElementById("profileMenuBtn");
        if (profileButton) profileButton.setAttribute("aria-expanded", "false");
    });

    setMobileView("home");
})();

// Public landing page navigation. The authenticated dashboard remains unchanged.
const publicLanding = document.getElementById("publicLanding");
const landingSignInButtons = [
    document.getElementById("landingSignIn"),
    document.getElementById("landingSignInTop")
].filter(Boolean);
const backToLandingButton = document.getElementById("backToLanding");

function showSignInScreen() {
    publicLanding.classList.add("hidden");
    loginScreen.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function showPublicLanding() {
    loginScreen.classList.add("hidden");
    publicLanding.classList.remove("hidden");
    window.scrollTo({ top: 0, behavior: "smooth" });
}

landingSignInButtons.forEach(function(button) {
    button.addEventListener("click", showSignInScreen);
});

if (backToLandingButton) {
    backToLandingButton.addEventListener("click", showPublicLanding);
}

// =====================================================
// 41. START APPLICATION - PUBLIC LANDING / AUTHENTICATED DASHBOARD
// =====================================================

async function startApplication() {
    try {
        try {
            await initializeFirebaseServices();
        } catch (firebaseInitError) {
            // Firebase must not prevent the existing Google/local app login.
            console.error("Firebase SDK initialization failed:", firebaseInitError);
        }

        loginScreen.classList.add("hidden");
        dashboardScreen.classList.add("hidden");
        document.getElementById("publicLanding").classList.add("hidden");
        document.getElementById("startupScreen").classList.remove("hidden");
        syncGoogleDriveBtn.disabled = true;

        currentUser = null;
        googleIdToken = null;
        googleAccessToken = null;
        tokenExpiresAt = 0;
        cloudFileId = null;
        transactions = [];

        // Restore the signed-in account from the secure HttpOnly session cookie.
        try {
            const sessionResponse = await fetch("/api/session", { credentials: "same-origin" });
            if (sessionResponse.ok) {
                const sessionData = await sessionResponse.json();
                if (sessionData.success && sessionData.user) {
                    currentUser = sessionData.user;
                    await openDatabase();
                    await migrateOriginalAccountData();
                    await loadTransactions();
                    accountEmail.textContent = currentUser.email;
                    document.getElementById("startupScreen").classList.add("hidden");
                    document.getElementById("publicLanding").classList.add("hidden");
                    dashboardScreen.classList.remove("hidden");
                    syncGoogleDriveBtn.disabled = false;

                    const firebaseUser = await waitForInitialFirebaseAuthState();
                    const googleProvider = firebaseUser && firebaseUser.providerData.find(function(provider) {
                        return provider.providerId === "google.com";
                    });

                    if (googleProvider && googleProvider.uid === currentUser.sub) {
                        try {
                            await initializeRealtimeSync();
                        } catch (realtimeError) {
                            console.error("Could not restore realtime sync:", realtimeError);
                            setSyncStatus("Signed in. Realtime sync could not start: " + realtimeError.message);
                        }
                    } else {
                        setSyncStatus("Session restored. Sign out and sign in again to activate realtime synchronization on this device.");
                    }

                    console.log("Login session restored successfully.");
                    return;
                }
            }
        } catch (sessionError) {
            console.warn("Could not restore login session:", sessionError);
        }

        currentUser = null;
        document.getElementById("startupScreen").classList.add("hidden");
        loginScreen.classList.add("hidden");
        document.getElementById("publicLanding").classList.remove("hidden");
        await initializeGoogleSignIn();
        console.log("Expense Tracker is ready. Please sign in.");
    } catch (error) {
        console.error("Application startup error:", error);
        document.getElementById("startupScreen").classList.add("hidden");
        loginScreen.classList.add("hidden");
        document.getElementById("publicLanding").classList.remove("hidden");
        loginStatus.textContent = "Unable to start the application: " + error.message;
    }
}

startApplication();
