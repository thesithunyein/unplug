import { Buffer } from "buffer";
import { parseAmount, priceAt, units } from "./amounts.js";
import { loadReferencePrice } from "./reference.js";

globalThis.Buffer ??= Buffer;
const byId = (id) => document.getElementById(id);
const el = Object.fromEntries(
  [...document.querySelectorAll("[id]")].map((node) => [node.id, node]),
);
const spotChart = new URL(
  "https://www.tradingview-widget.com/embed-widget/advanced-chart/?locale=en",
);
spotChart.hash = encodeURIComponent(
  JSON.stringify({
    symbol: "KRAKEN:SOLUSD",
    interval: "15",
    timezone: "Etc/UTC",
    theme: "light",
    style: "1",
    locale: "en",
    allow_symbol_change: false,
    hide_side_toolbar: true,
    withdateranges: true,
    save_image: false,
    "page-uri": location.origin + location.pathname,
  }),
);
el["spot-chart-frame"].src = spotChart.href;
const address = (key) => key.toString();
const short = (key) => `${address(key).slice(0, 4)}…${address(key).slice(-4)}`;
const localTime = (seconds) =>
  new Date(seconds * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  });
const now = () => Math.floor(Date.now() / 1000);
const sideLabel = (side) => (side === "yes" ? "Bull" : "Bear");
const question = (market) => `SOL · ${priceAt(market.strike, -6)} strike`;
const poolPrice = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});
const status = (market) =>
  market.winner
    ? "Settled"
    : now() < market.cutoff
      ? "Open"
      : now() < market.observation
        ? "Trading closed"
        : "Waiting for verified price";
const txUrl = (signature) =>
  `https://explorer.solana.com/tx/${encodeURIComponent(signature)}?cluster=devnet`;
const accountUrl = (key) =>
  `https://explorer.solana.com/address/${encodeURIComponent(address(key))}?cluster=devnet`;
let chain;
let wallet;
let removeWalletListeners = () => {};
let markets = [];
let market;
let quote;
let reviewRequest = 0;
let positionsRequest = 0;
let verificationRequest = 0;
let pending = false;
let loading = false;
let lastStatus;
let updatingReference = false;
let poolRequest = 0;

function clearPoolPrices() {
  poolRequest++;
  el["bull-price"].textContent = "—";
  el["bear-price"].textContent = "—";
}

async function refreshPoolPrices() {
  const item = market;
  if (!chain || !item || document.hidden || status(item) !== "Open") return;
  const request = ++poolRequest;
  try {
    const prices = await chain.indicativePrices(item);
    if (
      request !== poolRequest ||
      market?.id !== item.id ||
      status(item) !== "Open"
    )
      return;
    el["bull-price"].textContent = prices ? poolPrice.format(prices.yes) : "—";
    el["bear-price"].textContent = prices ? poolPrice.format(prices.no) : "—";
  } catch {
    if (request === poolRequest) clearPoolPrices();
  }
}

function feedback(node, message, error = false) {
  node.textContent = message;
  node.toggleAttribute("data-error", error);
}

function link(node, signature) {
  node.hidden = !signature;
  if (signature) node.href = txUrl(signature);
  else node.removeAttribute("href");
}

function notices(title, message, { showSpinner = false } = {}) {
  el["market-notice"].hidden = false;
  el["market-spinner"].hidden = !showSpinner;
  el["notice-title"].textContent = title;
  el["notice-text"].textContent = message;
}

function invalidateQuote() {
  reviewRequest++;
  quote = null;
  el.quote.hidden = true;
  el["order-button"].textContent = "Review order";
  el["order-button"].disabled = pending;
}

function renderList() {
  const openMarkets = markets.filter((item) => status(item) === "Open");
  const pastMarkets = markets.filter((item) => status(item) !== "Open");
  const open = openMarkets.length;
  el["market-availability"].hidden = markets.length === 0;
  el["market-availability"].textContent = open
    ? `${open} open ${open === 1 ? "market" : "markets"}`
    : "No open markets";
  el["market-list"].hidden =
    !open || (open === 1 && market?.id === openMarkets[0].id);
  el["market-history"].hidden = !pastMarkets.length;
  const history = el["market-history"];
  const buttonFor = (item, inHistory = false) => {
    const button = document.createElement("button");
    const strike = priceAt(item.strike, -6);
    const label = status(item);
    button.type = "button";
    if (inHistory) {
      button.className = "history-option";
      const price = document.createElement("span");
      price.textContent = strike;
      const state = document.createElement("span");
      state.className = "history-status";
      state.textContent = label === "Waiting for verified price" ? "Price pending" : label;
      button.append(price, state);
    } else {
      button.className = "button secondary";
      button.textContent = `${strike} · ${label}`;
    }
    button.setAttribute("aria-pressed", String(item.id === market?.id));
    button.disabled = pending;
    button.addEventListener("click", () => {
      if (inHistory) {
        history.open = false;
        history.querySelector("summary").focus();
      }
      selectMarket(item);
    });
    return button;
  };
  el["market-list"].replaceChildren(...openMarkets.map((item) => buttonFor(item)));
  el["past-market-list"].replaceChildren(
    ...pastMarkets.map((item) => buttonFor(item, true)),
  );
}

function renderMarket() {
  el.workspace.hidden = !market;
  if (!market) return;
  lastStatus = status(market);
  el["market-status"].textContent = lastStatus;
  el.question.textContent = question(market);
  el.observation.textContent = `Observation · ${localTime(market.observation)}`;
  el.cutoff.textContent = localTime(market.cutoff);
  el.observed.textContent = new Date(market.observation * 1000)
    .toISOString()
    .replace("T", " ")
    .replace(".000Z", " UTC");
  const oracleRule = market.pro
    ? "A fresh, signed Pyth Pro price at the exact observation time sets the result."
    : `The first eligible Pyth update within ${market.delay} seconds of observation sets the result.`;
  el["market-rule"].textContent =
    `Bull wins at or above ${priceAt(market.strike, -6)}. Bear wins below it. Each winning share pays 1 mUSDC. ${oracleRule}`;
  el["market-feed"].textContent = market.pro ? "Pyth Pro SOL/USD" : "Pyth SOL/USD";
  el["price-proof-label"].textContent = market.pro ? "Signed Pyth Pro report (base64)" : "Pyth price update account";
  el["market-explorer"].href = accountUrl(market.market);
  el["verify-current-market"].href = `#verify/${market.id}`;
  el.order.hidden = lastStatus !== "Open";
  el["test-funds"].hidden = el.order.hidden;
  el["jump-to-trade"].hidden = el.order.hidden;
  el["trade-closed"].hidden = !el.order.hidden;
  el["ticket-title"].textContent = el.order.hidden ? "Trading closed" : "Trade";
  el["trade-closed"].textContent = market.winner
    ? "Visit Positions to claim any winning shares."
    : "The market is waiting for its verified settlement price.";
  el["proof-strike"].textContent = priceAt(market.strike, -6);
  el["proof-price"].textContent = market.winner
    ? priceAt(market.price, market.exponent)
    : "Pending";
  el["proof-result"].textContent = market.winner
    ? sideLabel(market.winner)
    : "Pending";
  el.settle.hidden = Boolean(market.winner) || now() < market.observation;
  el["settle-button"].disabled = pending;
  el["order-button"].disabled = pending;
  feedback(
    el["proof-status"],
    market.winner
      ? `Pyth update published ${localTime(market.published)}.`
      : "The market settles when an eligible verified update is submitted.",
  );
}

function selectMarket(item, clear = true) {
  market = item;
  clearPoolPrices();
  void refreshPoolPrices();
  if (clear) {
    invalidateQuote();
    feedback(el["trade-status"], "");
    link(el["trade-receipt"], null);
    el["price-account"].value = "";
  }
  link(el["proof-link"], null);
  renderList();
  renderMarket();
  if (item?.winner)
    chain
      .settlementReceipt(item)
      .then((signature) => {
        if (market?.id === item.id) link(el["proof-link"], signature);
      })
      .catch(() => {});
}

async function load({ keepFeedback = false } = {}) {
  if (!chain || loading) return;
  loading = true;
  el.reload.disabled = true;
  el["verify-refresh"].disabled = true;
  if (!market)
    notices("Loading markets", "Checking Solana devnet.", { showSpinner: true });
  try {
    markets = await chain.loadMarkets();
    el["market-notice"].hidden = markets.length > 0;
    if (!markets.length)
      notices("No markets yet", "Check back after a SOL market opens.");
    selectMarket(
      markets.find((item) => item.id === market?.id) ?? markets[0],
      !keepFeedback,
    );
    if (!el.verify.hidden) void loadVerification();
    if (!el.positions.hidden) await loadPositions();
  } catch (error) {
    if (!el.verify.hidden)
      feedback(el["verify-status"], "Couldn’t refresh the market rules. Try again.", true);
    if (!market)
      notices(
        "Couldn’t load markets",
        error.message || "Try again in a moment.",
      );
    else
      feedback(
        el["trade-status"],
        "Couldn’t refresh markets. Try again.",
        true,
      );
  } finally {
    loading = false;
    el["market-spinner"].hidden = true;
    el.reload.disabled = pending;
    el["verify-refresh"].disabled = false;
  }
}

function notifyTrade(message, signature) {
  feedback(el["trade-status"], message);
  if (signature) link(el["trade-receipt"], signature);
}

async function handleOrder(event) {
  event.preventDefault();
  if (!chain || !market || pending) return;
  const item = market;
  const data = new FormData(el.order);
  const side = data.get("side");
  let amount;
  try {
    amount = parseAmount(String(data.get("amount")));
  } catch (error) {
    feedback(el["trade-status"], error.message, true);
    return;
  }
  if (
    quote?.marketId === item.id &&
    quote.side === side &&
    quote.amount === amount &&
    quote.expires > now()
  ) {
    if (!wallet) {
      showWallet();
      return;
    }
    await processTransaction(async () => {
      const signature = await chain.buy(item, quote, wallet, notifyTrade);
      notifyTrade("Trade confirmed.", signature);
      invalidateQuote();
    }, el["trade-status"]);
    return;
  }
  invalidateQuote();
  const request = reviewRequest;
  notifyTrade("Getting quote…");
  try {
    const response = await chain.review(item, side, amount);
    if (request !== reviewRequest || market?.id !== item.id) return;
    quote = response;
    el.total.textContent = `${units(amount)} mUSDC`;
    el.fee.textContent = `${units(quote.fee)} mUSDC`;
    el.minimum.textContent = `${units(quote.minimum)} shares`;
    el["estimated-payout"].textContent = `${units(quote.payout)} mUSDC`;
    el.quote.hidden = false;
    el["order-button"].textContent = wallet
      ? "Confirm in wallet"
      : "Connect wallet to trade";
    feedback(el["trade-status"], "Solana network fees are separate.");
  } catch (error) {
    if (request === reviewRequest)
      feedback(
        el["trade-status"],
        error.message || "Couldn’t load a quote. Try again.",
        true,
      );
  }
}

async function processTransaction(action, node) {
  if (pending) return;
  pending = true;
  renderList();
  el.amount.disabled = true;
  el.order.querySelector("fieldset").disabled = true;
  el["order-button"].disabled = true;
  el["settle-button"].disabled = true;
  el.reload.disabled = true;
  el.wallet.disabled = true;
  try {
    await action();
  } catch (error) {
    feedback(
      node,
      error.code === 4001
        ? "Wallet request rejected."
        : error.message || "Couldn’t submit the transaction.",
      true,
    );
  } finally {
    pending = false;
    renderList();
    el.amount.disabled = false;
    el.order.querySelector("fieldset").disabled = false;
    el["order-button"].disabled = false;
    el["settle-button"].disabled = false;
    el.reload.disabled = loading;
    el.wallet.disabled = false;
  }
}

async function loadPositions() {
  const owner = wallet?.publicKey?.toString();
  const request = ++positionsRequest;
  el["positions-list"].replaceChildren();
  el["position-refresh"].hidden = !wallet;
  el["positions-connect"].hidden = Boolean(wallet);
  if (!wallet || !chain) {
    el["positions-title"].textContent = wallet
      ? "Markets unavailable"
      : "Connect your wallet";
    feedback(
      el["positions-status"],
      wallet
        ? "The market connection is unavailable."
        : "See your shares and payouts.",
    );
    return;
  }
  el["positions-title"].textContent = "Your shares";
  feedback(el["positions-status"], "Loading positions…");
  try {
    const items = await chain.positions(wallet, markets);
    if (request !== positionsRequest || owner !== wallet?.publicKey?.toString())
      return;
    feedback(
      el["positions-status"],
      items.length ? "" : "No outcome shares in this wallet.",
    );
    for (const item of items) {
      const row = document.createElement("div");
      row.className = "position";
      const content = document.createElement("div");
      const heading = document.createElement("strong");
      heading.textContent = question(item.market);
      const meta = document.createElement("p");
      meta.textContent = `${sideLabel(item.side)} · ${units(item.amount)} shares · ${status(item.market)}`;
      content.append(heading, meta);
      const action = document.createElement("button");
      action.type = "button";
      const claimable = item.market.winner === item.side;
      action.className = `button ${claimable ? "primary" : "quiet"}`;
      action.textContent = claimable ? "Claim payout" : "View market";
      action.addEventListener("click", async () => {
        if (!claimable) {
          selectMarket(item.market);
          location.hash = "#markets";
          return;
        }
        if (pending || owner !== wallet?.publicKey?.toString()) return;
        action.disabled = true;
        await processTransaction(async () => {
          const signature = await chain.claim(
            item.market,
            wallet,
            (message, sig) => {
              feedback(el["positions-status"], message);
              if (sig) link(el["claim-receipt"], sig);
            },
          );
          link(el["claim-receipt"], signature);
          await loadPositions();
          feedback(el["positions-status"], "Payout claimed.");
        }, el["positions-status"]);
        action.disabled = false;
      });
      row.append(content, action);
      el["positions-list"].append(row);
    }
  } catch (error) {
    if (request === positionsRequest)
      feedback(
        el["positions-status"],
        error.message || "Couldn’t load positions. Try again.",
        true,
      );
  }
}

function updateWallet() {
  el.wallet.textContent = wallet?.publicKey
    ? short(wallet.publicKey)
    : "Connect wallet";
  if (quote && now() < quote.expires)
    el["order-button"].textContent = wallet
      ? "Confirm in wallet"
      : "Connect wallet to trade";
  if (!el.positions.hidden) void loadPositions();
}

function showWallet() {
  const choices = el["wallet-options"];
  choices.replaceChildren();
  if (wallet) {
    feedback(el["wallet-status"], address(wallet.publicKey));
    const disconnect = document.createElement("button");
    disconnect.className = "button secondary";
    disconnect.textContent = "Disconnect";
    disconnect.addEventListener("click", async () => {
      try {
        await wallet.disconnect();
      } catch {
        feedback(
          el["wallet-status"],
          "Couldn’t disconnect from the wallet.",
          true,
        );
        return;
      }
      removeWalletListeners();
      wallet = null;
      updateWallet();
      el["wallet-dialog"].close();
    });
    choices.append(disconnect);
  } else {
    feedback(el["wallet-status"], "Choose a Solana wallet.");
    const mobile =
      /Android|iPad|iPhone|iPod/i.test(navigator.userAgent) ||
      (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
    const app = location.origin + location.pathname;
    const destination = encodeURIComponent(app + location.hash);
    const referrer = encodeURIComponent(app);
    for (const [name, icon, provider, homepage, browse] of [
      [
        "Phantom", "phantom.svg", window.phantom?.solana,
        "https://phantom.com/download", "https://phantom.com/ul/browse/",
      ],
      [
        "Solflare", "solflare.svg", window.solflare,
        "https://www.solflare.com/download/", "https://solflare.com/ul/v1/browse/",
      ],
    ]) {
      const option = document.createElement(provider ? "button" : "a");
      option.className = "wallet-option";
      const logo = document.createElement("img");
      logo.src = import.meta.env.BASE_URL + icon;
      logo.alt = "";
      logo.width = logo.height = 34;
      const label = document.createElement("span");
      label.textContent = name;
      const action = document.createElement("span");
      action.className = "wallet-action";
      action.textContent = provider ? "Connect" : mobile ? "Open app" : "Install";
      option.append(logo, label, action);
      if (!provider) {
        if (mobile) option.href = `${browse}${destination}?ref=${referrer}`;
        else {
          option.href = homepage;
          option.target = "_blank";
          option.rel = "noopener noreferrer";
        }
        choices.append(option);
        continue;
      }
      option.type = "button";
      option.addEventListener("click", async () => {
        const buttons = [...choices.querySelectorAll("button")];
        buttons.forEach((button) => {
          button.disabled = true;
        });
        try {
          await provider.connect();
          if (!provider.publicKey)
            throw new Error("The wallet did not provide an address.");
          wallet = provider;
          removeWalletListeners();
          const onDisconnect = () => {
            removeWalletListeners();
            wallet = null;
            updateWallet();
          };
          const onChange = (key) => {
            if (!key) onDisconnect();
            else updateWallet();
          };
          provider.on?.("disconnect", onDisconnect);
          provider.on?.("accountChanged", onChange);
          removeWalletListeners = () => {
            provider.off?.("disconnect", onDisconnect);
            provider.off?.("accountChanged", onChange);
          };
          updateWallet();
          el["wallet-dialog"].close();
        } catch (error) {
          feedback(
            el["wallet-status"],
            error.message || "Couldn’t connect this wallet.",
            true,
          );
        } finally {
          buttons.forEach((button) => {
            button.disabled = false;
          });
        }
      });
      choices.append(option);
    }
  }
  el["wallet-dialog"].showModal();
}

function navigate() {
  const pages = ["markets", "positions", "verify", "docs"];
  const [route, section] = location.hash.slice(1).split("/");
  const current = pages.includes(route) ? route : "markets";
  for (const target of pages) {
    const active = target === current;
    el[target].hidden = !active;
    const link = document.querySelector(`.top nav [href="#${target}"]`);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const titles = { markets: "SOL price markets", positions: "Positions", verify: "Verify a market", docs: "Docs" };
  document.title = `Unplug · ${titles[current]}`;
  if (current === "positions") void loadPositions();
  if (current === "verify") void loadVerification();
  if (current === "docs" && section) {
    const heading = document.getElementById(section);
    if (heading?.matches("#docs h2")) heading.scrollIntoView({ block: "start" });
  }
}

function showEvidence(type, receipt, emptyMessage) {
  const tx = el[`verify-${type}-link`];
  const state = el[`verify-${type}-state`];
  link(tx, receipt?.signature);
  state.textContent = receipt?.paid !== undefined
    ? ` · ${units(receipt.paid)} mUSDC`
    : receipt ? "" : emptyMessage;
  const id = type === "creation" ? "creator" : type;
  const walletLink = el[`verify-${id}-wallet`];
  walletLink.hidden = !receipt?.wallet;
  if (receipt?.wallet) {
    walletLink.href = accountUrl(receipt.wallet);
    walletLink.textContent = short(receipt.wallet);
    walletLink.title = receipt.wallet;
  }
}

async function loadVerification() {
  const request = ++verificationRequest;
  const select = el["verify-market"];
  const direct = location.hash.slice(1).split("/")[1];
  const current = markets.find((item) => item.id === (direct || select.value))
    ?? markets.find((item) => item.winner)
    ?? markets[0];
  el["verify-refresh"].hidden = !chain;
  select.disabled = !current;
  el["verify-details"].hidden = !current;
  if (!current) {
    feedback(el["verify-status"], loading || !chain ? "Loading market rules…" : "No market rules available.");
    return;
  }
  select.replaceChildren(...markets.map((item) => new Option(
    `${question(item)} · ${status(item)}`, item.id,
  )));
  select.value = current.id;
  feedback(el["verify-status"], "");
  const utc = (seconds) => new Date(seconds * 1000).toISOString().replace("T", " ").replace(".000Z", " UTC");
  el["verify-strike"].textContent = priceAt(current.strike, -6);
  el["verify-cutoff"].textContent = utc(current.cutoff);
  el["verify-observation"].textContent = utc(current.observation);
  el["verify-window"].textContent = current.pro ? "Exact observation time" : `${current.delay} seconds`;
  el["verify-feed"].textContent = current.pro ? "Pyth Pro SOL/USD · 1-second feed" : "Pyth SOL/USD";
  const verifyResult = el["verify-result"];
  const resultStatus = status(current);
  verifyResult.textContent = current.winner
    ? `${sideLabel(current.winner)} won`
    : resultStatus === "Waiting for verified price" ? "Price pending" : resultStatus;
  verifyResult.dataset.state = current.winner ? "settled" : resultStatus === "Open" ? "open" : "pending";
  el["verify-price"].textContent = current.winner ? priceAt(current.price, current.exponent) : "Pending";
  el["verify-published"].textContent = current.winner ? utc(current.published) : "Pending";
  el["verify-published"].hidden = !current.winner;
  el["verify-market-link"].href = accountUrl(current.market);
  el["verify-rule-link"].href = accountUrl(current.rule);
  el["verify-authority-link"].href = accountUrl(current.authority);
  el["verify-update-link"].hidden = true;
  el["verify-independence"].textContent = "";
  showEvidence("creation", null, "Checking transaction…");
  showEvidence("settlement", null, current.winner ? "Checking transaction…" : "Awaiting settlement");
  showEvidence("claim", null, current.winner ? "Checking transaction…" : "Available after settlement");

  const lookups = [
    ["creation", chain.creationEvidence(current), "Creation transaction unavailable"],
  ];
  if (current.winner) lookups.push(
    ["settlement", chain.settlementEvidence(current), "Settlement transaction unavailable"],
    ["claim", chain.claimEvidence(current), "No payout in recent transactions"],
  );
  const wallets = {};
  await Promise.all(lookups.map(async ([type, lookup, emptyMessage]) => {
    try {
      const receipt = await lookup;
      if (request !== verificationRequest || el.verify.hidden) return;
      showEvidence(type, receipt, emptyMessage);
      if (receipt?.wallet) wallets[type] = receipt.wallet;
      if (type === "settlement" && receipt?.priceAccount) {
        el["verify-update-link"].href = accountUrl(receipt.priceAccount);
        el["verify-update-link"].hidden = false;
      }
    } catch {
      if (request === verificationRequest && !el.verify.hidden)
        showEvidence(type, null, "Receipt lookup failed. Refresh to retry.");
    }
  }));
  if (request === verificationRequest && !el.verify.hidden && wallets.creation && wallets.settlement) {
    const message = wallets.creation === wallets.settlement
      ? "The creator paid the settlement transaction fee."
      : "A different wallet paid the settlement transaction fee.";
    const separateClaim = wallets.claim && new Set(Object.values(wallets)).size === 3;
    el["verify-independence"].textContent = separateClaim
      ? "Creation, settlement fees, and payout used three distinct wallet addresses."
      : message;
  }
}

el.order.addEventListener("submit", handleOrder);
el.order.addEventListener("input", () => {
  invalidateQuote();
  if (!pending) feedback(el["trade-status"], "");
});
el.wallet.addEventListener("click", showWallet);
el["positions-connect"].addEventListener("click", showWallet);
el["jump-to-trade"].addEventListener("click", () => el["ticket-title"].focus());
el.reload.addEventListener("click", () => load());
el["verify-market"].addEventListener("change", () => {
  history.replaceState(history.state, "", `#verify/${el["verify-market"].value}`);
  void loadVerification();
});
el["verify-refresh"].addEventListener("click", () => load({ keepFeedback: true }));
const marketHistory = el["market-history"];
marketHistory.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !marketHistory.open) return;
  event.preventDefault();
  marketHistory.open = false;
  marketHistory.querySelector("summary").focus();
});
document.addEventListener("click", (event) => {
  if (marketHistory.open && !marketHistory.contains(event.target))
    marketHistory.open = false;
});
el["position-refresh"].addEventListener("click", () =>
  load({ keepFeedback: true }),
);
el.settle.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!wallet) {
    showWallet();
    return;
  }
  const selected = market;
  if (!selected || !chain) return;
  const proof = el["price-account"].value.trim();
  void processTransaction(async () => {
    const signature = await chain.settle(
      selected,
      proof,
      wallet,
      (message, id) => {
        feedback(el["proof-status"], message);
        if (id) link(el["proof-link"], id);
      },
    );
    await load({ keepFeedback: true });
    if (market?.id === selected.id) {
      link(el["proof-link"], signature);
      feedback(el["proof-status"], "Market settled.");
    }
  }, el["proof-status"]);
});
window.addEventListener("hashchange", navigate);
navigate();

async function refreshReference() {
  if (updatingReference || document.hidden) return;
  updatingReference = true;
  try {
    const update = await loadReferencePrice();
    const age = now() - update.published;
    if (age < -5 || age > 180) throw new Error("Price data is stale.");
    el["reference-value"].textContent = priceAt(
      update.price,
      update.exponent,
      2,
    );
    el["reference-time"].textContent =
      `Updated ${new Date(update.published * 1000).toLocaleTimeString()}`;
  } catch {
    el["reference-value"].textContent = "—";
    el["reference-time"].textContent = "Price unavailable";
  } finally {
    updatingReference = false;
  }
}
void refreshReference();
setInterval(refreshReference, 30000);
setInterval(refreshPoolPrices, 30000);
document.addEventListener("visibilitychange", refreshReference);
document.addEventListener("visibilitychange", refreshPoolPrices);

setInterval(() => {
  if (pending) return;
  if (quote && now() >= quote.expires) {
    invalidateQuote();
    feedback(el["trade-status"], "This quote expired. Review a fresh order.");
  }
  if (market && status(market) !== lastStatus) {
    invalidateQuote();
    renderMarket();
    renderList();
    if (!el.verify.hidden) void loadVerification();
  }
}, 1000);

const config = window.UNPLUG_CONFIG ?? {};
const defaultResolver = "H3jmVyTX9FLjr4nMbagrMFtzb6BYsPQMQhDHTqJtG4xG";
const resolver =
  config.resolver ?? import.meta.env.VITE_RESOLVER_PROGRAM ?? defaultResolver;
const proResolver = config.proResolver ?? import.meta.env.VITE_PRO_RESOLVER_PROGRAM ??
  (resolver === defaultResolver ? "8fPVMxFugpK52FaUNFmaXVDdacTiwDW5UjWMex5uBFeu" : undefined);
if (!resolver)
  notices("Trading unavailable", "No Unplug market deployment is configured.");
else {
  import("./chain.js")
    .then(({ createChain }) => {
      chain = createChain(
        config.rpc ??
          import.meta.env.VITE_SOLANA_RPC ??
          "https://api.devnet.solana.com",
        resolver,
        proResolver,
      );
      el.reload.hidden = false;
      return load();
    })
    .catch((error) => {
      const message = error.message || "Couldn’t start the market connection.";
      notices("Trading unavailable", message);
      if (!el.verify.hidden) feedback(el["verify-status"], message, true);
    });
}
