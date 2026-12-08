# Estimating masked MUC2 in an unseen donor

The estimand is the mean absolute error for a uniformly chosen donor patch, averaging over its 1,800 core cells. Each donor has one duodenum section. Each target is the published tissue-normalized MUC2 fluorescence z-score for a segmented cell. A test section supplies coordinates and the nine other marker measurements. The question concerns prediction when those covariates are already measured throughout the section.

## What the graph adds

Let $X\in\mathbb R^{m\times9}$ contain the allowed markers within one section, including the support cells around the scored patch. For core cell $i$, let $N_k(i)$ be its $k$ nearest other cells in Euclidean image pixels. Distance ties resolve by ascending archive ID. The rectangular sparse operator $W$ has entries $W_{ij}=\mathbf1[j\in N_k(i)]/k$. Its rows sum to one. The two designs are $X_{\rm core}$ and $[X_{\rm core},WX]$. The additional columns describe local average fluorescence, with no MUC2 anywhere in $X$. Averaging cannot recover cell-specific variation that is absent from the other markers.

One control permutes the rows of $WX$ within each patch while preserving each cell's own predictors. This preserves the marginal distribution and cross-marker correlations of context vectors but breaks their assignment to cells. A single fixed permutation provides a comparator. It does not yield a permutation-test significance level. Neighborhood feature construction draws on spatial omics work using joint cell and neighborhood representations. [BANKSY](https://doi.org/10.1038/s41588-024-01664-3)

## Linear and additive ridge

For each coordinate $u$ of a design row, the additive basis contains $u$, $(u-q_{0.5})_+$ and $(u-q_{0.9})_+$. Training quantiles place the two knots. This continuous piecewise-linear function permits different slopes across the marker's range. The cell-only and graph models have 27 and 54 columns respectively. In the linear ablations each coordinate contributes just $u$. Each basis column is centered and scaled using the current training partition. Near-constant columns use scale one. All models include an unpenalized intercept.

For the resulting standardized matrix $Z$, define $G=Z^\top Z/n$, $c=Z^\top(y-\bar y)/n$. Differentiating the penalized mean squared error gives

$$
\min_\beta \frac{\lVert y-\bar y-Z\beta\rVert^2}{2n}
 +\frac{\lambda}{2}\lVert\beta\rVert^2,\qquad
(G+\lambda I)\hat\beta=c .
$$

If $G=Q\operatorname{diag}(s_j)Q^\top$, the solution is $Q\operatorname{diag}((s_j+\lambda)^{-1})Q^\top c$. Positive penalties give a unique coefficient vector even with correlated neighborhood features. Reusing the decomposition evaluates the full penalty path. Taking the trace of the fitted-value operator gives effective degrees of freedom $1+\sum_j s_j/(s_j+\lambda)$, conditional on the fitted basis and selected penalty. The leading one represents the intercept. Across the eight training folds the selected primary spatial fits used **28.10–28.68 effective degrees of freedom** after rounding to two decimals.

The solver checks the stationary equation on every fit. A separate numerical test solves the augmented least-squares system with rows $[Z;\sqrt{n\lambda}I]$ by SVD and compares predictions. The reported effective degrees of freedom describe shrinkage within a fit and exclude uncertainty from tuning.

## Donors, tuning and interpretation

Each outer fold withholds one complete donor. Within the other seven, six train and one validates in each of seven inner folds. The objective for selection is the unweighted average of the seven validation MAEs. Each candidate refits all knots and scales. The full seven-donor fit then predicts the outer donor. The study publishes every candidate's inner score, the selected penalty and neighborhood size, the held-out prediction for every core cell, and all failed comparisons. [Nested validation](https://doi.org/10.1186/1471-2105-7-91) · [Validation for structured observations](https://doi.org/10.1111/ecog.02881)

For donor $d$, define $\Delta_d=\mathrm{MAE}_{\rm cell,d}-\mathrm{MAE}_{\rm spatial,d}$. A positive value favors neighbors. The mean was **+0.00205 z**. Omitting one donor's score at a time gives means from **−0.01750 to +0.01159 z**. This descriptive sensitivity calculation keeps the original eight fitted predictions fixed. The sign depends on which donors are included.

Using the seven training donors' 90th percentile to stratify each test donor, the primary spatial model's equal-donor MAE was **1.139 z** for the high-MUC2 group and **0.191 z** for the remaining cells. The groups contain 1,434 and 12,966 cells respectively. The stratification uses the measured target retrospectively to locate failure. The subgroup cannot be identified this way in a genuinely masked deployment.

## Why change the loss?

The training median won the primary comparison. A constant that minimizes absolute loss is a median, whereas squared loss targets a mean. To examine that mismatch, an exploratory follow-up retained the additive basis and fitted a differentiable approximation to absolute loss,

$$
L(b,\beta)=\frac{1}{n}\sum_i\left(\sqrt{r_i^2+\delta^2}-\delta\right)
 +\frac{\lambda}{2}\lVert\beta\rVert^2,\qquad r_i=b+z_i^\top\beta-y_i .
$$

With $\psi_i=r_i/\sqrt{r_i^2+\delta^2}$, the intercept gradient is $\bar\psi$ and the coefficient gradient is $Z^\top\psi/n+\lambda\beta$. The pointwise curvature $\delta^2/(r_i^2+\delta^2)^{3/2}$ is positive. Large residuals have bounded influence on the loss gradient. The implementation uses L-BFGS, checks convergence and the final gradient, and compares the analytic gradient against finite differences. It fixes $\delta=0.05$ z, $\lambda=0.01$ and $k=8$ before running the follow-up.

Robust cell-only and spatial MAEs were **0.193083** and **0.193054 z**, compared with **0.198111 z** for the median. At identical features, knots, neighborhood size and penalty, squared-loss refits scored **0.304695** and **0.318152 z**. This matched comparison isolates the loss change within the chosen setup. The follow-up reused the eight donors after inspecting their primary results. An untouched cohort would be needed to confirm its ranking.

## Data boundary

The source authors normalized fluorescence by tissue before publication. This includes information from the assayed test tissue. The model predicts a value on that published scale. Recomputing a normalization from raw test MUC2 would require access to the channel being masked. The release supports a retrospective masked-column experiment. Cross-batch absolute fluorescence, acquisition-time channel replacement and transfer of the 3D packing model to another donor remain open questions.

Each donor contributes one coordinate-selected central patch. This balances donor weights and preserves local neighborhoods, but may miss other compartments. Donor, patch composition and imaging differences cannot be disentangled with one patch per donor. The eight donor scores are the relevant units of evidence. Their training folds overlap. The atlas reports individual effects and their sensitivity, with no cell-level independence assumption.
