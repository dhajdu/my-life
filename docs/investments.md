# Investments guide

The Investments page (`/life/investments`) shows what you own, what you watch, and what it is worth now. The Chart page beside it has live candles from 15 minutes to a month. Both are for looking: they never connect to a broker or an exchange account, and nothing here can place a trade.

It does not matter where you invest. Any broker, exchange, wallet or pension works, and you can have as many accounts as you like: an account is only a name you choose.

## Bring in what you own

Most brokers and exchanges can export your positions or show them on one screen. Give that to your AI coding agent (Claude Code, Codex, Cursor or similar), opened in your copy of the code:

- **An export:** the positions or holdings file your broker lets you download, usually a CSV.
- **A statement:** a PDF with your holdings on it.
- **A screenshot:** of the screen that lists your positions.
- **Your own words:** for one purchase or sale.

> Import the positions in this file into My Life, following docs/investments.md. Call the account "My broker". Show me the list before you save it.

> I bought 10 shares of Example Corp (EXMP) in My broker at $25 each, on March 3. Add it to My Life, following docs/investments.md.

Keep these files outside the repository, or delete them afterwards, so they are never committed.

The app does not log in to your accounts. There is no import button and no automatic sync yet: when something changes, send the agent a new export or tell it what you did.

## What it covers

- Stocks and funds with a ticker on Yahoo Finance, coins, cash balances, and long futures positions.
- Totals add up in US dollars, so hold only names priced in USD for now. A watch list can hold any currency.
- Prices from Yahoo Finance, with CoinGecko for crypto highs. Free, no key, and unofficial: a price can be late or missing, and the page says how old it is.

## For the agent

Run SQL with `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1`. Read the row first, make the change, read it back, and show the owner the before and after. Ask if a price, amount or account is unclear. Never write real holdings into a file in the repository.

For an import, read the whole file first and show the owner a table: name, ticker, account, quantity, average price, cost. Say which rows you could not match to a ticker instead of guessing. After their yes, add each name (step 1), then open each position (step 2). For an account that is already there, compare it with what is saved and propose only the differences: `buy`, `sell`, `close` or `update`.

**The owner's id**, needed below:

```sql
select u.id from auth.users u join public.life_settings s on lower(u.email) = s.owner_email;
```

**1. Add the name**, once for each stock or coin held or watched:

```sql
insert into public.market_assets (owner_id, symbol, name, kind, yahoo_symbol, coingecko_id, watch_list, sort_order)
values ('<owner id>', 'EXMP', 'Example Corp', 'stock', 'EXMP', null, 'watch', 10);
```

- `kind`: `stock`, `crypto` or `cash` (a stablecoin or dollar balance, always worth 1; it needs no `yahoo_symbol`).
- `yahoo_symbol`: the ticker on finance.yahoo.com. Coins look like `BTC-USD`; some have a number, so check it.
- `coingecko_id`: coins only, from the coin's page on coingecko.com, e.g. `bitcoin`.
- `watch_list`: `watch` for the main list, `security` for the second list, or null for held but not watched.
- `currency`: `USD` unless the stock trades in another. Totals add up in US dollars, so hold only names priced in USD.

**2. Change a holding** only through `holding_change()`. It updates the position and writes its history together. Do not insert into `holdings` directly.

```sql
-- open a position
select * from public.holding_change('<owner id>', 'exmp', 'open',
  '{"symbol":"EXMP","account":"My broker","kind":"stock","quantity":10,"entry_price":25,"cost":250}', p_on => '2026-03-03');
-- buy more, or sell some (price is per share)
select * from public.holding_change('<owner id>', 'exmp', 'buy', p_quantity => 5, p_price => 30, p_on => '2026-04-01');
select * from public.holding_change('<owner id>', 'exmp', 'sell', p_quantity => 3, p_price => 32, p_on => '2026-04-20');
-- sell all of it
select * from public.holding_change('<owner id>', 'exmp', 'close', p_price => 35, p_on => '2026-05-02');
-- correct a number, or undo: put back values from holding_changes.before
select * from public.holding_change('<owner id>', 'exmp', 'update', '{"cost":251.5}');
```

- The second value is a short name you choose for the position: lowercase letters, digits and hyphens.
- `account` is the owner's own name for it, up to 60 characters. Spell it the same way every time: a different spelling is a different account.
- `kind` is `stock` (funds too), `coin`, `cash` or `long`.
- Pass `p_on`. Without it the date is today in UTC.
- A trade does not move cash by itself. If the owner tracks a cash balance, change that too.

**3. A long** (`kind` `long`: a futures position that gains when the price rises) also needs `margin`, and can carry `leverage`, `breakeven_price`, `maintenance_margin` and `stop_price`. Its live candles and price come from Bybit's public `<SYMBOL>USDT` contract, whichever exchange it is held on, so they can differ a little from the owner's exchange. Copy the numbers from the exchange's positions screen.

- `wipeout_price` is the exchange's liquidation price. With it, set `caution_below` and `danger_below`, where `caution_below` is above `danger_below` and `danger_below` is above `wipeout_price`. Propose the two warning lines and let the owner choose. Leave all three out if the exchange shows no liquidation price.
- On cross margin the liquidation price moves with every trade and deposit, so ask for the new one each time. Changing the size of a long needs its new `margin` and `wipeout_price` in the same call.
- The margin is already part of the account's cash or stablecoin balance. Add that balance as a `cash` holding in the same account, or the total is short.

## Phone alerts for a long

The app can send an iPhone notification when a long falls into its caution or danger zone. It needs three things:

1. Your own build of the iPhone app (`mobile/README.md`), version 1.3.0 or later, with notifications allowed.
2. A paid Vercel plan. The free plan runs scheduled jobs once a day, which is too slow to be a warning.
3. This entry in `crons` in `vercel.json`, then a push to deploy:

```json
{ "path": "/api/life/cron/prices", "schedule": "*/5 * * * *" }
```

The alert is a convenience, not protection. The prices are unofficial, the liquidation price is a copy that goes out of date, and a fast fall can beat a 5-minute check. Set a stop-loss on the exchange itself.

Without the schedule, prices still update whenever you open the page, and every 30 seconds while it is open.

## Good to know

- The chart's futures candles come straight from Bybit's public feed to your browser. Bybit does not serve every country, including the United States; where it is blocked, the chart shows Yahoo's price of the coin and says so.
- The chart is drawn by TradingView's Lightweight Charts. Its licence needs the TradingView notice and link to stay on the page.
- Ask and the MCP assistant cannot read your holdings.
- A coin with a freak price in its first hours can make every later price look like a collapse. `LAUNCH` in `src/lib/life/shared/investments-math.ts` lets you leave that spike out of its high.
- Nothing here is investment advice.
