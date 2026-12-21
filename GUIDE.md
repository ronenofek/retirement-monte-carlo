# How to use the Retirement Monte Carlo simulator

## Disclaimer (please read)

This is a personal planning toy, not financial advice. The author is not a financial advisor, tax advisor or actuary. The model is deliberately simple and leaves out many things that matter in real life (see "What the model does not do" below). Results depend entirely on the assumptions you enter, and small changes in those assumptions can change the outcome a lot. Use it to explore ideas and ask better questions, then check important decisions with a qualified professional.

Your numbers stay on your computer. The app runs locally in your browser and only saves to a file in your own project folder (`public/retirement_inputs.json`), which is excluded from git.

## What it does, in one paragraph

The app runs your plan thousands of times (the "trials"). In each run, every year gets a random investment return, a random inflation rate and a random tax rate, drawn around the averages you set. While you work, contributions go in. After you retire, your spending is paid first from guaranteed income (Social Security, pension, other income) and the rest is withdrawn from savings, plus tax. A run "succeeds" if savings never hit zero after retirement, all the way to the end of the plan. The success rate is the share of runs that succeeded.

## Reading the results

- **Success rate:** share of simulated futures where the money lasted. Many planners treat roughly 80 to 90% as comfortable; 100% usually means you are under-spending or over-saving. Green, amber and red colours are just rough guides.
- **Median balance at horizon:** the middle outcome at the end of the plan. Half the runs ended above it, half below.
- **Bad case (10th percentile) / Good case (90th percentile):** 1 in 10 runs ended below the bad case; 1 in 10 ended above the good case.
- **Range of outcomes chart:** the line is the median balance by age. The darker band covers the middle 50% of runs (25th to 75th percentile), the lighter band the middle 80% (10th to 90th).
- **Histogram:** how the ending balances are spread across all runs. A tall bar at zero means many runs ran out of money.

All amounts on the charts are in **future (nominal) dollars**, not today's dollars, so large numbers decades away are partly inflation.

Results change slightly every time you move a slider, because the runs are random. Use 5,000 or 10,000 trials for steadier numbers.

## The fields

### You & Partner
| Field | Meaning | Impact |
|---|---|---|
| Your age / Partner's age | Current ages. | Set the timeline. The simulation follows your age year by year. |
| Your retirement age | When your contributions stop **and withdrawals start**. | Big impact. Retiring later means more years of saving and fewer years of spending. |
| Partner's retirement age | When your partner's contributions stop. | Only affects contributions. The household's withdrawals start when *you* retire. |
| Life expectancy (both) | How long to plan for. | The plan runs until the later of the two. Longer horizon means lower success. Be generous here (90 to 95 is common). |
| Medicare eligibility age | Usually 65 in the US. | Ends the "bridge" phase (see Spending). |

### Savings
| Field | Meaning | Impact |
|---|---|---|
| Starting investable balance | Everything invested for retirement today: 401(k), IRA, brokerage, etc. Not your home. | The single biggest driver. |
| Your / Partner's annual contribution | What each of you adds per year until each retires. | Matters most when retirement is many years away. |
| Salary growth | Yearly increase applied to contributions. | Small effect unless you have many working years left. |

### Market assumptions
| Field | Meaning | Impact |
|---|---|---|
| Return, pre-/post-retirement (avg) | Average yearly investment return, **before** inflation, before and after you retire. Post-retirement is usually lower because portfolios get more conservative. | Very large impact. A 1% difference over 30 years changes outcomes dramatically. |
| Volatility | How much returns swing year to year (standard deviation). Stock-heavy portfolios are around 15 to 18%, balanced ones around 8 to 12%. | Higher volatility lowers the success rate even with the same average, because bad years early in retirement hurt the most. |
| Inflation (avg) / volatility | Yearly price increases. | Spending and all income grow with inflation, so higher inflation mostly hurts through the gap between returns and inflation. |

### Taxes on withdrawals
| Field | Meaning | Impact |
|---|---|---|
| Effective tax rate (avg) | Your blended average tax on money withdrawn from savings, **not** your top bracket. Often 10 to 25%. | Each withdrawal is grossed up: to spend $80K net at 20% tax, the model withdraws $100K. |
| Tax rate uncertainty | How unsure you are about that rate (future tax law, where you will live). | Small to moderate effect. |

### Retirement income
All amounts are yearly, in **today's dollars**, and grow with inflation.
| Field | Meaning | Impact |
|---|---|---|
| Social Security, you / partner + start age | Expected yearly benefit and the age it starts. Use the estimate from ssa.gov for the matching start age (a later start means a bigger benefit). | Large. It reduces how much you must withdraw every year for life. |
| Other income | Any other yearly income after you retire (part-time work, rent, consulting). | Starts when you retire and continues to the end of the plan. |
| Pension income + start age | Yearly pension. | Starts at the later of your retirement and the start age. Note: treated as fully inflation-adjusted, which many pensions are not. |

### Spending
In **today's dollars**, grown with inflation every year.
| Field | Meaning | Impact |
|---|---|---|
| Bridge phase | Yearly spending from your retirement until both of you reach Medicare age. Usually higher, because you pay for private health insurance. | Large, especially if you retire early. |
| Medicare & SS phase | Yearly spending after that. | Usually the largest single lever after the starting balance. |

Spending while you are still working is assumed to come from salary, not savings.

### Simulation and data file
- **Trials:** number of simulated futures. More is steadier but slower.
- **Load / Save:** reads or writes your inputs to `public/retirement_inputs.json` (only works with `npm run dev`). If the file doesn't exist, the app uses built-in example numbers.

## What the model does not do

Treat results as directional, not exact. The model does not include:
- Different account types (traditional, Roth, taxable), real tax brackets, Required Minimum Distributions, or taxes on Social Security.
- Survivor logic: when one partner passes away, spending and the other's income do not change.
- Spending that changes with age, large one-off expenses, long-term care, or adjusting spending after bad years.
- Realistic market behaviour: returns are drawn independently each year from a bell curve, so it underplays crashes, long bear markets and links between inflation and returns.
- Investment fees (lower your return assumptions to account for them).
- Home equity, inheritances, or annuities beyond the pension field.

## Tips
- Change one field at a time and watch the success rate, to learn which levers matter most for you.
- Try a pessimistic scenario (lower returns, higher inflation, longer life) as a stress test.
- Revisit once a year with updated balances.
