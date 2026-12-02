let isSearching = false;
let reservedDomains;
let searchTimeout;
const DOMAIN_PATTERN = /^[a-zA-Z0-9_][a-zA-Z0-9._-]*/;

const searchDomain = document.getElementById("search-domain");
const resultCard = document.getElementById("result-card");
const resultNone = document.getElementById("result-none");
const resultError = document.getElementById("result-error");
const resultReserved = document.getElementById("result-reserved");
const resultParentMissing = document.getElementById("result-parent-missing");
const resultParentNS = document.getElementById("result-parent-ns");
const resultNestedOwner = document.getElementById("result-nested-owner");
const parentOwnerLink = document.getElementById("parent-owner-link");
const parentOwner = document.getElementById("parent-owner");
const userAvatar = document.getElementById("user-avatar");
const userGitHubLink = document.getElementById("user-gh");
const userGitHubName = document.getElementById("user-gh-name");

async function fetchReservedDomains() {
    try {
        if (!reservedDomains) {
            const res1 = await fetch("https://raw.githubusercontent.com/is-a-dev/register/main/util/reserved.json");
            if (!res1.ok) throw new Error(`Failed to fetch reserved domains: ${res1.statusText}`);

            const res2 = await fetch("https://raw.githubusercontent.com/is-a-dev/register/main/util/internal.json");
            if (!res2.ok) throw new Error(`Failed to fetch internal domains: ${res2.statusText}`);

            reservedDomains = [...await res1.json(), ...await res2.json()];
            searchDomain.disabled = false;

            const params = new URLSearchParams(window.location.search);
            const subdomain = params.get("d");

            if (subdomain) {
                searchDomain.placeholder = `e.g. ${subdomain}`;
            } else {
                searchDomain.placeholder = "e.g. william";
            }

        }
    } catch (error) {
        console.error(error.message);
    }
}

function hideResults() {
    [resultCard, resultNone, resultError, resultReserved, resultParentMissing, resultParentNS, resultNestedOwner]
        .forEach((el) => el.classList.add("hidden"));
}

function isReserved(domain) {
    return (
        reservedDomains?.includes(domain) ||
        reservedDomains?.some((pattern) => /\[/.test(pattern) && new RegExp(pattern).test(domain))
    );
}

async function fetchDomain(name) {
    const response = await fetch(`https://raw.githubusercontent.com/is-a-dev/register/main/domains/${name}.json`);
    if (response.ok) return response.json();
    if (response.status === 404) return null;
    throw new Error("Something went wrong");
}

function setParentName(name) {
    document.querySelectorAll(".parent-name").forEach((el) => {
        el.textContent = name;
    });
}

// Mirrors the nested-subdomain rules in register/tests/domains.test.js:
// every parent must exist, no parent may have NS records, and only the
// top-level parent's owner may register the nested subdomain.
async function checkNestedAvailability(search) {
    const labels = search.split(".");
    const parents = [];
    for (let i = 1; i < labels.length; i++) {
        const parent = labels.slice(i).join(".");
        if (!parent.startsWith("_")) parents.push(parent);
    }

    let topParentData = null;
    for (const parent of parents) {
        const parentData = await fetchDomain(parent);
        if (!parentData) {
            setParentName(parent);
            resultParentMissing.classList.remove("hidden");
            return;
        }
        if (parentData.records && parentData.records.NS) {
            setParentName(parent);
            resultParentNS.classList.remove("hidden");
            return;
        }
        topParentData = parentData;
    }

    if (!topParentData) {
        resultNone.classList.remove("hidden");
        return;
    }

    setParentName(parents[parents.length - 1]);
    parentOwnerLink.href = `https://github.com/${topParentData.owner.username}`;
    parentOwner.textContent = topParentData.owner.username;
    resultNestedOwner.classList.remove("hidden");
}

async function check() {
    const search = searchDomain.value.trim().replace(/\s/g, "-").toLowerCase();
    if (!search || isSearching) return;

    hideResults();

    if (isReserved(search)) {
        resultReserved.classList.remove("hidden");
        return;
    }

    isSearching = true;
    try {
        const data = await fetchDomain(search);
        if (data) {
            propagateResult(data, search);
        } else if (search.includes(".")) {
            await checkNestedAvailability(search);
        } else {
            resultNone.classList.remove("hidden");
        }
    } catch (error) {
        console.error(error.message);
        resultError.classList.remove("hidden");
    } finally {
        isSearching = false;
    }
}

function propagateResult(data, search) {
    resultCard.classList.remove("hidden");
    const githubURL = `https://github.com/${data.owner.username}`;
    userAvatar.src = `${githubURL}.png?size=64`;
    userGitHubLink.href = githubURL;
    userGitHubName.textContent = data.owner.username;
}

searchDomain.addEventListener("input", function () {
    const inputValue = this.value.trim();

    if (!inputValue) {
        clearTimeout(searchTimeout);
        hideResults();
        return;
    }

    const matchedValue = inputValue.match(DOMAIN_PATTERN);
    if (matchedValue) {
        searchDomain.value = matchedValue[0];
    }

    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(check, 1000);
});

fetchReservedDomains();
