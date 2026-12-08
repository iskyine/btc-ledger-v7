# BTC Ledger V7

The bot starts in BTC and trades one asset at a time. It allocates 20% of
portfolio equity to a rebound in ETH/BTC, SOL/BTC or RAY/BTC.

At the start of each 15-minute step, it ranks the three assets by their
six-hour BTC return through the previous step. Each asset must have 25
consecutive closing prices through that step. The highest positive return
qualifies. Ties go to the first asset in ETH, SOL, RAY order.

The leader becomes a buy when its current close is at least 1.2% below the
highest of the preceding 24 closes and above its previous close. The entry
buys 20% at the next open. The competition version holds a single position.
It keeps the remaining BTC available until the position has been sold.

A sale closes the position at the next available scheduled fill when either
of these conditions holds at a decision close:

- Estimated sale proceeds after the 0.3% sale fee reach 102% of the BTC
  originally spent, including the purchase fee.
- At least an hour has elapsed since the buy filled and the last two
  closes each show a negative six-hour BTC return.

After a filled sale the bot waits 30 minutes before placing another buy.
If it still has zero fills after 64 hours from the first observed candle,
it requests a 20% ETH position to meet the participation rule. After 68
hours it will use the first available asset for this fallback. Buy signals
stop 30 minutes before the nominal end. The engine liquidates any remaining
position and charges its closing fee.

The program reads each candle from stdin, responds on stdout, and tracks
fills using the next scheduled candle's open. A missing next candle cancels
the outstanding order. It uses integer pBTC and integer asset quantities
for portfolio accounting. Relative-strength ranking uses price ratios.

We compared fixed and staged sizing, with and without the relative-weakness
exit, on disjoint 72-hour BTC-quoted historical windows. The fixed position
with the weakness exit achieved the highest mean competition score among
these four candidates in the selection period. Validation used later windows
and the official practice recording.
