
console.log("Expense Tracker Started!");

// =====================================================
// 1. GOOGLE CONFIGURATION
// =====================================================

const GOOGLE_CLIENT_ID =
    "495004159815-tcli0rp3gokhcdf378qki27jc5vsajil.apps.googleusercontent.com";

const GOOGLE_SCOPE =
    "openid email profile https://www.googleapis.com/auth/drive.appdata";

const CLOUD_FILE_NAME = "my-expense-tracker-data.json";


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

const searchInput = document.getElementById("searchTransaction");
const typeFilter = document.getElementById("typeFilter");
const categoryFilter = document.getElementById("categoryFilter");
const monthFilter = document.getElementById("monthFilter");
const clearFiltersBtn = document.getElementById("clearFilters");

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

// =====================================================
// 4. CATEGORIES
// =====================================================

const incomeCategories = [
    "Salary",
    "Freelance",
    "Business",
    "Investment",
    "Gift",
    "Other Income"
];

const expenseCategories = [
    "Food",
    "Travel",
    "Shopping",
    "Bills",
    "Rent",
    "Entertainment",
    "Health",
    "Education",
    "Other Expense"
];


// =====================================================
// 5. UPDATE CATEGORIES
// =====================================================

function updateCategories(type) {

    categoryInput.innerHTML =
        '<option value="">Select category</option>';

    const categories = type === "income"
        ? incomeCategories
        : expenseCategories;

    categories.forEach(function(category) {

        const option = document.createElement("option");

        option.value = category;
        option.textContent = category;

        categoryInput.appendChild(option);

    });

}


// =====================================================
// 6. OPEN INCOME FORM
// =====================================================

addIncomeBtn.addEventListener("click", function() {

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

    expenseForm.reset();

    editingTransactionId = null;
    currentType = "";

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

        if (
            !legacyDb.objectStoreNames.contains("transactions") ||
            !legacyDb.objectStoreNames.contains("syncMetadata")
        ) {
            throw new Error("Original database structure is invalid.");
        }

        // Read original transactions and metadata.
        const legacyData = await new Promise(function(resolve, reject) {

            const tx = legacyDb.transaction(
                ["transactions", "syncMetadata"],
                "readonly"
            );

            const transactionRequest =
                tx.objectStore("transactions").getAll();

            const metadataRequest =
                tx.objectStore("syncMetadata").get("deletedIds");

            let oldTransactions;
            let oldDeletedIds;

            transactionRequest.onsuccess = function() {
                oldTransactions = transactionRequest.result || {};
            };

            metadataRequest.onsuccess = function() {
                oldDeletedIds = metadataRequest.result?.value || {};
            };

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
        alert("Please enter a valid amount.");
        return;
    }

    if (!category) {
        alert("Please select a category.");
        return;
    }

    if (currentType !== "income" && currentType !== "expense") {
        alert("Please select Income or Expense.");
        return;
    }

    if (!date) {
        alert("Please select a date.");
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

            console.log("Transaction saved:", transaction);

            editingTransactionId = null;
            currentType = "";

            expenseForm.reset();

            transactionForm.classList.add("hidden");

            loadTransactions();

            scheduleCloudSync();

        };

        tx.onerror = function() {

            console.error("Save failed:", tx.error);

            alert("Unable to save transaction.");

        };

        tx.onabort = function() {

            alert("Transaction was not saved.");

        };

    } catch(error) {

        console.error("Save error:", error);

        alert("Unable to save transaction.");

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

            console.log("Transactions loaded:", transactions);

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

            totalIncome += Number(transaction.amount);

        } else if (transaction.type === "expense") {

            totalExpenses += Number(transaction.amount);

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

}


// =====================================================
// 16. MONTHLY SUMMARY
// =====================================================

function updateMonthlySummary() {

    const selectedMonth = summaryMonthInput.value;

    let monthlyIncome = 0;
    let monthlyExpenses = 0;

    transactions.forEach(function(transaction) {

        if (transaction.date.startsWith(selectedMonth)) {

            if (transaction.type === "income") {
                monthlyIncome += Number(transaction.amount);
            }

            if (transaction.type === "expense") {
                monthlyExpenses += Number(transaction.amount);
            }

        }

    });

    const monthlySavings = monthlyIncome - monthlyExpenses;

    monthlyIncomeDisplay.textContent =
        formatCurrency(monthlyIncome);

    monthlyExpensesDisplay.textContent =
        formatCurrency(monthlyExpenses);

    monthlySavingsDisplay.textContent =
        formatCurrency(monthlySavings);

}


// =====================================================
// 17. CURRENCY FORMAT
// =====================================================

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
            return transaction.category;
        })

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

    transactionList.innerHTML = "";

    const searchText = searchInput.value.toLowerCase().trim();

    const selectedType = typeFilter.value;
    const selectedCategory = categoryFilter.value;
    const selectedMonth = monthFilter.value;

    const filteredTransactions = transactions.filter(function(transaction) {

        const matchesSearch =
            transaction.category.toLowerCase().includes(searchText) ||
            (transaction.description || "").toLowerCase().includes(searchText);

        const matchesType =
            selectedType === "all" ||
            transaction.type === selectedType;

        const matchesCategory =
            selectedCategory === "all" ||
            transaction.category === selectedCategory;

        const matchesMonth =
            selectedMonth === "" ||
            transaction.date.startsWith(selectedMonth);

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
            <div class="transaction-details">

                <strong>${escapeHTML(transaction.category)}</strong>

                <p>${escapeHTML(transaction.description || "No description")}</p>

                <small>${escapeHTML(transaction.date)}</small>

            </div>

            <div class="transaction-right">

                <strong style="color: ${color}">
                    ${sign}${formatCurrency(Number(transaction.amount))}
                </strong>

                <div class="transaction-actions">

                    <button class="edit-btn">Edit</button>

                    <button class="delete-btn">Delete</button>

                </div>

            </div>
        `;

        transactionList.appendChild(item);


        // DELETE TRANSACTION

        const deleteBtn = item.querySelector(".delete-btn");

        deleteBtn.addEventListener("click", async function() {

            const confirmDelete = confirm(
                "Are you sure you want to delete this transaction?"
            );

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

                    alert("Unable to delete transaction.");

                };

            } catch(error) {

                console.error("Delete error:", error);

                alert("Something went wrong while deleting.");

            }

        });


        // EDIT TRANSACTION

        const editBtn = item.querySelector(".edit-btn");

        editBtn.addEventListener("click", function() {

            editingTransactionId = transaction.id;

            currentType = transaction.type;

            formTitle.textContent = "Edit Transaction";

            updateCategories(transaction.type);

            amountInput.value = transaction.amount;
            categoryInput.value = transaction.category;
            descriptionInput.value = transaction.description || "";
            dateInput.value = transaction.date;

            transactionForm.classList.remove("hidden");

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
            transaction.date.startsWith(selectedMonth)
        ) {

            const category = transaction.category;

            if (!categoryTotals[category]) {
                categoryTotals[category] = 0;
            }

            categoryTotals[category] += Number(transaction.amount);

        }

    });

    const labels = Object.keys(categoryTotals);
    const values = Object.values(categoryTotals);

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
// 24. BACKUP - EXPORT
// =====================================================

function exportBackup() {

    if (transactions.length === 0) {

        alert("No transactions available to backup.");

        return;

    }

    const backupData = JSON.stringify(transactions, null, 4);

    const blob = new Blob([backupData], {
        type: "application/json"
    });

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;

    link.download =
        `expense-backup-${getTodayDate()}.json`;

    document.body.appendChild(link);

    link.click();

    document.body.removeChild(link);

    URL.revokeObjectURL(url);

    alert("Backup downloaded successfully!");

}

exportBackupBtn.addEventListener("click", exportBackup);


// =====================================================
// 25. BACKUP - IMPORT
// =====================================================

importBackupBtn.addEventListener("click", function() {

    backupFileInput.click();

});

backupFileInput.addEventListener("change", async function() {

    const file = backupFileInput.files[0];

    if (!file) return;

    try {

        const backupData = JSON.parse(await file.text());

        if (!Array.isArray(backupData)) {

            throw new Error("Invalid backup file format.");

        }

        const validBackup = backupData.every(function(item) {

            return (
                item &&
                Number.isFinite(item.id) &&
                (item.type === "income" || item.type === "expense") &&
                Number.isFinite(item.amount) &&
                item.amount > 0 &&
                typeof item.category === "string" &&
                item.category.trim() !== "" &&
                typeof item.date === "string" &&
                /^\d{4}-\d{2}-\d{2}$/.test(item.date) &&
                (
                    item.description === undefined ||
                    typeof item.description === "string"
                )
            );

        });

        if (!validBackup) {

            throw new Error("Backup contains invalid transaction data.");

        }

        const db = await openDatabase();

        const tx = db.transaction(
            ["transactions", "syncMetadata"],
            "readwrite"
        );

        const store = tx.objectStore("transactions");

        const metadataStore = tx.objectStore("syncMetadata");

        const metadataRequest = metadataStore.get("deletedIds");

        const now = Date.now();

        const deletedMap = {};

        metadataRequest.onsuccess = function() {

            Object.assign(
                deletedMap,
                metadataRequest.result?.value || {}
            );

            backupData.forEach(function(item) {

                const restoredItem = {
                    ...item,
                    createdAt: item.createdAt || now,
                    updatedAt: now
                };

                delete deletedMap[String(item.id)];

                store.put(restoredItem);

            });

            metadataStore.put({
                key: "deletedIds",
                value: deletedMap
            });

        };

        tx.oncomplete = function() {

            alert("Backup restored successfully!");

            loadTransactions();

            scheduleCloudSync();

        };

        tx.onerror = function() {

            alert("Unable to restore backup.");

        };

    } catch(error) {

        alert("Restore failed: " + error.message);

    } finally {

        backupFileInput.value = "";

    }

});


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

        googleIdToken = response.credential;

        // Verify the Google ID token through our Vercel backend.
        const verificationResponse = await fetch("/api/verify-google", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                credential: googleIdToken
            })

        });

        const verificationData = await verificationResponse.json();

        if (!verificationResponse.ok || !verificationData.success) {

            throw new Error(
                verificationData.message || "Google account verification failed."
            );

        }

        currentUser = verificationData.user;

        loginStatus.textContent = "Connecting to your Google Drive...";

        // Request Drive authorization.
        await requestGoogleAccessToken("");

        // Confirm that the Drive token belongs to the same Google account.
        const userInfoResponse = await fetch(
            "https://www.googleapis.com/oauth2/v3/userinfo",
            {
                headers: {
                    Authorization: "Bearer " + googleAccessToken
                }
            }
        );

        if (!userInfoResponse.ok) {

            throw new Error("Unable to verify your Google Drive account.");

        }

        const driveUser = await userInfoResponse.json();

        if (driveUser.sub !== currentUser.sub) {

            throw new Error(
                "The Google Drive account does not match your signed-in account."
            );

        }

        // Open this account's private database.
        await openDatabase();

        // Migrate old records only for the original account.
        await migrateOriginalAccountData();

        // Display the signed-in account.
        accountEmail.textContent = currentUser.email;

        loginScreen.classList.add("hidden");
        dashboardScreen.classList.remove("hidden");

        // Enable the dashboard.
        syncGoogleDriveBtn.disabled = false;

        loginStatus.textContent = "";

        // Load this account's transactions.
        await loadTransactions();

        setSyncStatus("Google Drive connected. Synchronizing...");

        // Download/merge this account's cloud records.
        await syncWithGoogleDrive(false);

        console.log("Signed in successfully:", currentUser.email);

    } catch(error) {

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

            auto_select: true

        });

        // Render the manual sign-in button before requesting automatic sign-in.
        google.accounts.id.renderButton(
            googleSignInButton,
            {
                theme: "filled_black",
                size: "large",
                shape: "rectangular",
                text: "signin_with",
                width: 300
            }
        );

        // Attempt to restore the previously authorized Google account.
        // Keep the manual button available if automatic sign-in is unavailable.
        google.accounts.id.prompt(function(notification) {
            if (notification.isNotDisplayed()) {
                console.warn(
                    "Google One Tap was not displayed:",
                    notification.getNotDisplayedReason()
                );
            } else if (notification.isSkippedMoment()) {
                console.warn(
                    "Google One Tap was skipped:",
                    notification.getSkippedReason()
                );
            }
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

function logoutUser() {

    // Do not allow an account switch while cloud data is being written.
    if (syncInProgress) {
        alert(
            "Google Drive synchronization is still running. " +
            "Please wait for it to finish before logging out."
        );
        return;
    }

    const confirmLogout = confirm(
        "Are you sure you want to log out?"
    );

    if (!confirmLogout) {
        return;
    }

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

    // Hide dashboard and show login screen.
    dashboardScreen.classList.add("hidden");
    loginScreen.classList.remove("hidden");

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

    loginStatus.textContent = "You have been logged out.";

    console.log("User logged out successfully.");

}


// Logout button event.
logoutBtn.addEventListener("click", logoutUser);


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

    console.log("Sync status:", message);

}


// =====================================================
// 37. AUTOMATIC CLOUD SYNC
// =====================================================

function scheduleCloudSync() {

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

    setSyncStatus("Internet restored. Preparing synchronization...");

    if (googleAccessToken) {

        scheduleCloudSync();

    } else {

        setSyncStatus(
            "Internet restored. Click Sync Now to reconnect."
        );

    }

});

window.addEventListener("offline", function() {

    setSyncStatus(
        "You are offline. Transactions will remain saved on this device."
    );

});


// =====================================================
// 41. START APPLICATION - LOGIN FIRST
// =====================================================

async function startApplication() {

    try {

        // Show login while Google checks whether the previous session can be restored.
        loginScreen.classList.remove("hidden");
        dashboardScreen.classList.add("hidden");

        // Disable dashboard synchronization until login.
        syncGoogleDriveBtn.disabled = true;

        // Clear any previous account information.
        currentUser = null;
        googleIdToken = null;
        googleAccessToken = null;
        tokenExpiresAt = 0;
        cloudFileId = null;

        transactions = [];

        // Initialize Google sign-in.
        await initializeGoogleSignIn();

        console.log("Expense Tracker is ready. Please sign in.");

    } catch(error) {

        console.error("Application startup error:", error);

        loginStatus.textContent =
            "Unable to start the application: " + error.message;

    }

}

startApplication();
