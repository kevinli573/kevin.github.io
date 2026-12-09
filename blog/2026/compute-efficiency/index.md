---
layout: post
title: Evaluate with Cross-Entropy? No, Compute Efficiency!
description: Academic architecture research in the age of scaling.
author: Kevin Y. Li
author_url: https://www.kevinyli.com
affiliation: CMU
date: 2026-12-07
permalink: /blog/2026/compute-efficiency/
canonical_url: https://www.kevinyli.com/blog/2026/compute-efficiency/
unlisted: true
sitemap: false
---

<nav class="post-toc" aria-label="Contents" markdown="block">
**Contents**

* Contents
{:toc}
</nav>

For months now, I've started to notice that many industry practices for architecture and modeling research have not really percolated into academia.
There has been a host of very informative tech report releases this fall, and many of the pretraining recipes, notably scaling methodology, were aspects I had picked up during my summer internship but rarely saw in papers from academia.
Compute efficiency, one metric crucial to scaling progress in industry, has really molded how I think about pretraining and architecture research recently, and I would like to see it more prevalent in academic papers.
Hopefully by the end of this blog, you will be able to understand how even small-scale research, done right, can predictably lead to large-scale improvements.

When scaling is all you need,
> Research papers should properly compute and report compute efficiency in the age of scaling.

<details id="some-context" markdown="block">
<summary>Some context on why I wrote this blog (feel free to skip).</summary>

I intend this piece to be a more informal, stream-of-consciousness style of writing.

For some reason -- maybe partially to procrastinate working on my thesis proposal[^proposal], or partially to spew my opinions into the ether in some subconscious effort to immortalize myself in model weights -- I finally decided to reflect, gather my thoughts, and write a blog on *compute efficiency* and architecture research in academia in the age of scaling.
Hopefully, the pretraining data-filter deems my writing *high quality* enough not to be pruned before making it into the gradients.

I spent this most recent summer working on pretraining.
I have returned to Pittsburgh a lot more opinionated than when I left, much to the annoyance of some of my friends.
Many of my takes revolve around the role of academia and research.
Since most of my past few years have revolved around architecture research, I, naturally, also have some opinions on it.
While I won't put any of the spicier ones in writing, i.e., in this blog, so as not to ruffle any more feathers[^sydney], I will discuss one important metric/concept that I think should be used more in academic architecture research: compute efficiency (also referred to as efficiency gain, or compute multiplier, you get the idea).

If you've discussed pretraining research with me anytime in the past two, three months, I've probably mentioned compute efficiency.
I probably also recommended you read the [MAI tech report](https://microsoft.ai/pdf/mai-thinking-1.pdf), which I think anyone who wants to get a sense of how industry makes pretraining changes should read.
Reflection's [Beam model technical report](https://reflection.ai/documents/beam-model-tech-report) is also a great read, especially their "Scaling Methodology" section, which overlaps with some of the content in this blog.

</details>

## What is compute efficiency?

**Compute efficiency** (CE), not to be confused with cross-entropy, itself is a metric of how compute effective an architectural change is.
Concretely, it measures the relative compute a baseline would need to reach the same performance as a proposed change \[[1](#ref-gundlach2025originalgorithmicprogressai), [2](#ref-microsoft2026mai)\].

To estimate the amount of compute a baseline would need, one could train a very granular assortment of baselines with varying compute budgets to match the performance.
*But* researchers have found that the performance of models[^pretraining-loss] usually follows a predictable trend, hence scaling laws.
Thus, a standard power law is fit to the losses of a baseline across its scaling ladder, i.e., at multiple model scales, each with some *fixed tokens per parameter (TPP) ratio*.

To estimate the baseline compute needed, a standard power-law scaling curve is fit to its performance $$L(C)$$, i.e., pretraining validation loss, across compute budgets $$C$$ (usually FLOPs):

$$
\begin{equation}
\label{constrained-learning:eq:power_law}
\begin{aligned}
    L(C) = E + \frac{A}{C^\alpha},
\end{aligned}
\end{equation}
$$

where $$E$$ is the irreducible loss, $$A$$ is the scaling coefficient, and $$\alpha$$ is the scaling exponent.
Our [Ripple v1.0 baseline plot](#ripple-blog-fit) shows an example of a scaling law fit with six runs that model the relation between training compute budget and validation loss under a fixed experimental setup, e.g., model architecture, optimizer used, data mixture, etc.

Getting a good baseline fit by nailing the scaling recipe is crucial.
We want the fit to extrapolate well, and we will see what happens if the fit deviates from true performance later in the blog.
While I won't go into too much detail about developing robust scaling recipes, there are quite a few informative papers and blogs that have come out in recent years: the line of work from the Marin team's [Delphi project](https://openathena.ai/blog/delphi/) was very nice.

With the baseline set, we can now compare other setups to it.
The general idea is that a better setup should be able to reach the baseline's performance with less compute; that extra compute can then be saved or used to further train the better variant.
Suppose we have a proposed method that uses $$C^{\prime}$$ compute and achieves $$L^{\prime}$$ loss.
To determine the baseline compute needed to reach $$L^{\prime}$$, we can simply invert the baseline fit $$L(\cdot)$$ to get $$L^{-1}(L^{\prime})$$.

The run's compute efficiency $$G(L^{\prime})$$ is the ratio of the baseline compute to actual compute used:

$$
\begin{equation}
\label{eq:ce}
G(L') = \frac{L^{-1}(L')}{C'} = \left(\frac{A}{L' - E}\right)^{1/\alpha}\,\frac{1}{C'}.
\end{equation}
$$

Here, a "positive" CE of 1.2× indicates the baseline would require 20% more compute than used to reach the same performance.
Conversely, a "negative" CE of 0.8× indicates the baseline would only need 80% of the compute used.
In general, CE can be slightly noisy, and I've heard that a CE between 0.95× and 1.05× is generally seen as a wash.
This sentiment is also supported by the most recent Beam report out of Reflection \[[3](#ref-reflection2026beam)\], and can be seen in our plot below where the compute efficiency of baseline runs deviates slightly from 1× due to imperfections in the baseline power-law fit.

There are other variants beyond the standard compute efficiency covered in this blog, such as MFU-adjusted[^mfu] or wall-clock-adjusted compute efficiency.
While compute requirements are generally a decent proxy for speed, certain algorithms may have fundamental trade-offs, e.g., backpropagation through time limiting parallelism leading to lower MFU, which some of these compute efficiency variants would capture better.

As mentioned above, keep the tokens per parameter (TPP) fixed within a ladder.
This is something that many academic architecture papers don't take into consideration (mine included!) even when not directly calculating compute efficiency, most likely for historical reasons; I discuss this more later in the blog.

<details markdown="block">
<summary>Why fix TPP?</summary>

Chinchilla scaling laws found that the optimal allocation of compute increased model parameter count and token budget proportionally \[[4](#ref-hoffmann2022chinchilla), [5](#ref-pearce2024reconciling)\].
Thus, holding TPP fixed keeps the relative allocation of parameter count to token count comparable across scales.
And while the original paper suggested that 20 TPP was the optimal ratio, we live in a world where models are overtrained for many reasons, e.g., serving constraints, infrastructure limitations for larger models, etc. \[[6](#ref-sardana2024beyond), [7](#ref-grattafiori2024llama)\].
So, what should the TPP be fixed to?

The second MAI pretraining report \[[8](#ref-microsoft2026frontier)\], which I also highly recommend, seems to fix the TPP to 625[^mai-tokens], as their scaling ladders were used to estimate the final "hero run", aka final model.
I would imagine other labs are doing something similar.
Fortunately, the scaling of overtrained models is also predictable \[[9](#ref-gadre2024reliable)\].

I, personally, think that it is completely reasonable for academia to work with 20 TPP.

</details>

### So what, why care?

Now there might be the following question.
Why does this matter, and can't we just directly compare the losses of the baselines and comparisons?
The power of CE comes less from an evaluation at a single point than from the trends that arise when comparing across a scaling ladder.
Even if a change provides modest wins at a certain scale, we would like to estimate how well the gains hold before dedicating resources to training at the next scale.

For instance, a flat, positive CE across multiple model scales would suggest that the change would probably hold at larger scales and would be good to incorporate.
However, a positive CE that declines with compute would be a cause for concern, as it suggests that the benefits may vanish after a certain point.

## Compute efficiency in practice

Let's look at a real-life example of compute efficiency in action.
Here is the scaling plot from Ricursive's Ripple-65B release \[[10](#ref-ricursive2026ripple)\].

![Scaling curves of Ripple ladders on dolma_stack.]({{ '/assets/img/2026-10-27-compute-efficiency/ricursive_scaling.png' | relative_url }}?v=c21b6957)

In the figure, we see a variant of compute efficiency at work.
Instead of determining the amount of compute required by the baseline to reach the *Final* Ripple point, here it is inverted where it is estimating the amount of compute it would take the *Final* Ripple recipe to reach the baseline performance.

Plots like these are quite common, but at least for me, are generally a bit hard to decipher, especially when I'm trying to determine the marginal utility of changes[^ripple-plot].
Compute efficiency plots look cleaner in my opinion, because they directly plot the multiplier at each scale.

Let's take the data from the original Ripple plot and rearrange it to make the trends more apparent.

### Fitting the baseline
Using Ripple v1.0 as the baseline[^olmo-fit], we can fit a power law to its reported losses[^huber-loss].
{% include ripple-chart.liquid part="fit" %}

> **General note on fitting.** The power law is usually **not** fit on all points within the scaling ladder but on some subset. The remaining points are used to check the extrapolation of the fit.

In our case, for the sake of demonstration and getting the best fit (potentially at the cost of extrapolation), I used all six v1.0 points to fit the curve.
If I had fit only on the first five points and predicted the performance of the final rung of the ladder, I would have underestimated the loss by 0.0217, or by 1.8%.
This can lead to some significant changes in our efficiency metrics later on, but let's cross that bridge when we get to it.
For now, let's move on to the second part: calculating compute efficiency!

### Compute efficiency across changes
Following equation $$\eqref{eq:ce}$$, we can plot out the compute efficiencies at each of the subsequent ladders and the original OLMo 3 baseline and analyze the trends.
While the default plot displays the compute efficiency of each version relative to Ripple v1.0, we also have a variant which baselines each ladder to the prior accepted version.
The caveat here is that our fits are based on performance on Code `dolma_stack`, which is not reflective of the training distribution and probably not the only metric used.

{% include ripple-chart.liquid part="efficiency" %}

Our plot also shows just how important training data is, something that should already have been pretty clear in the original Ricursive plot as well.
The changes from ladders v1.1 to v1.6 improve compute efficiency to around 1.7× of v1.0, but the new data mixture immediately increases it to more than 7× (more than 4× relative to v1.6), with increasing gains with more compute.
It really also shows how detrimental non-optimal hyperparameters, such as batch size, learning rate, etc., can be when it comes to training larger and larger models: the compute efficiency of OLMo 3 relative to v1.0 takes a nosedive at around $$10^{20}$$ FLOPs.

The compute efficiency plot also directly supports some of the decisions made by the team when moving from version to version.
Between v1.1 and v1.2, we see that additional pre-norm is neutral at small compute budgets but gives increasing gains with more compute.
The introduction of global NoPE and learning rate cooldown (v1.5) also provides increasing gains.
Thus far, our compute efficiency plots line up well with architecture and optimization decisions made across versions, but the remaining changes seem to have a bit less correlation with our trends.

*However*, I would trust their decisions over our compute efficiency plots, as I believe that the compute efficiency trends would line up with the final decisions if the dataset used was more comprehensive than what was reported in the blog.
But let's still take a look at the remaining changes.
The compute efficiency trend of the sigmoid gated attention is a bit more noisy, and v1.4 (mHC) seems to show pretty consistent gains on top of v1.3.
Finally, the gains of the value residuals seem to be diminishing as the gain decreases from 1.25× to an estimated 1.09× across the ladder.
Again, I would like to reemphasize that these values are based on one dataset and don't show the full picture.

> Why is a good baseline fit so important?

Recall how I mentioned that if I had used only five of the v1.0 rungs to fit the ladder, it would have led to a 1.8% miss in predicting the performance of the last, sixth rung.
While this error seems small, it can have a snowballing effect, especially as the compute scale increases.
There is a ≈7× difference in compute between the largest v1.0 model and the largest final recipe model which compounds the misfit.
If we had used the five-rung fit, the relative compute efficiency gain between v1.0 and v1.1 at the largest v1.1 run would have actually decreased to around a 0.8× compute efficiency, compared to the current 1.09× compute efficiency.
At the final-recipe rung, estimated compute efficiency falls from 20.8× to a more modest, but still impressive, 5.5×.
So, it's pretty important to fit the baseline properly!

Given the sensitivity of scaling, is academia allocating its limited compute effectively?

## Academic architecture research in the age of scaling

If you look at most architecture research papers on arXiv, the main evaluation setup is pretty standard: train 125M, 350M, 760M, 1.3B models on some fixed token count, commonly 100B, of your favorite dataset, such as FineWeb-Edu.
My personal opinion is that this approach to validating performance is *quite outdated* in the age of scaling, especially when we want to predict whether the gains from a certain change will hold given larger compute budgets.
I'm not sure where this trend exactly started, but it seems to have taken hold at least a few years ago.
For instance, models introduced in 2023, such as Pythia \[[11](#ref-biderman2023pythia)\], RWKV \[[12](#ref-peng2023rwkv)\], and Mamba-1 \[[13](#ref-gu2023mamba)\][^mamba-scaling] all trained on the roughly 300B tokens of the Pile, and RetNet \[[14](#ref-sun2023retentive)\] trained on 100B tokens.
Even papers focused on pretraining more generally used 100B as the token budget \[[15](#ref-hernandez2022repeateddata)\].
My hypothesis is that this is more of an artifact of pre-scaling deep learning research where the intuition was to use *all* the training data for each model scale.

The reason why this setup is no longer as relevant is directly tied to why scaling laws and scaling research have been so prevalent: we want to predict the performance of a certain model before dedicating massive amounts of effort and resources to pretraining it.
Assume there was some magical device which took in as input experimental configurations, e.g., architecture design, optimizer setup, training horizon, training data, etc., and was able to immediately, with no cost, produce the model parameters.
In this world, I don't think anyone would care about scaling laws: everyone would just sweep across all possible conceivable hyperparameter combinations on all the data they had to try to find the configuration that resulted in the best model.
However, such a device doesn't exist, which is why scaling laws are fit to reduce the cost of reaching a great final model.

Under this desideratum of predictability, the current convention of evaluating architecture changes (in academic settings) leads to a critical issue --- keeping performance predictable.
With a fixed token budget, smaller models see more tokens per parameter and are therefore much more overtrained than their larger counterparts.
Thus, trends established under this training setup come with a rather large asterisk: sure, the new change outperforms the baseline in these settings, but they don't really help guide practical scale-ups [^fixed-token-budget].
You may have noticed that I haven't discussed too much about selecting hyperparameters or experimental setups.
The reason I haven't touched on them too much is that I've been grappling quite a bit with the question: what is the role of academia in architecture research in the age of scaling?
Is it expected for research and results coming out of universities to be directly transferrable to industry?

I'll give some examples that might help illustrate my point better.
Ideally, both the baselines and proposed runs use optimal hyperparameters, e.g., peak learning rate, weight decay, batch size; however, properly tuning all of these is quite expensive, even if you try to fit power laws of the hyperparameters themselves.
Most papers just stick with hyperparameters passed down from established literature.
It's also pretty common now to see frontier models trained with a mix of optimizers, for instance using Muon for weight matrices and AdamW for the rest.
Should all papers adopt this setup, or is it still fine for papers to continue to validate new models with AdamW?
There are so many examples of the gap within experimental setups between academia and industry, beyond scale and data, that I won't belabor the point.
Maybe a higher-level question would be:
> What should academic (architecture) research have to demonstrate? Is a simple setup enough, or should results hold under frontier practices?

### Where I stand

I find it unlikely that whatever notion of AGI or ASI will be solved at a scale which is obtainable for academia: scaling is likely a core factor.
However, I believe that it is very possible for academia to introduce improvements that play a large role.
Thus, experiments should aim to demonstrate how well proposed methodologies hold up across model scale, and to do so, like I've alluded to in previous paragraphs, **experiments should fix tokens per parameter.**

It would be nice to see additional experiments that adopt more frontier training procedures, e.g., optimizer setup, hyperparameter optimization, MoE-utilization, to align better with best practices, and maybe with enough momentum, the new settings would become the norm.
However, compute is generally sparse in academia, and inertia is hard to stop, so I understand the hesitancy to adopt new and adjust existing experimental procedures[^compute-scale].

<details markdown="block">
<summary>Should TPP include embedding (non-backbone) parameters?</summary>

Here, when I refer to "embedding", I am referring to *both* the input embedding and the output embedding layers.
So, the total parameter count is the combination of backbone and embedding parameters.

The answer is still contested.

Kaplan utilized non-embedding parameter count to fit their scaling laws, while Chinchilla used total parameter count, and it is current consensus that Chinchilla's takeaways were more accurate.
Follow-up work that attempted to reconcile Kaplan and Chinchilla attributed the differences to the smaller scale Kaplan tested on and Chinchilla's counting of embedding parameters \[[16](#ref-porian2024resolving), [5](#ref-pearce2024reconciling)\], while PaLM 2 found that non-embedding parameter count led to a better scaling fit \[[17](#ref-anil2023palm2)\].
Note that these original scaling law papers used tied embeddings, where the weights of the input and output embeddings were shared, but more recent releases have started to keep them untied.

Consensus is also mixed in the research community, with papers counting embedding parameters \[[18](#ref-portes2025retrieval), [19](#ref-li2024datacomp), [20](#ref-ferbach2026logarithmic)\], excluding embedding parameters \[[3](#ref-reflection2026beam), [21](#ref-hu2024minicpm)\], and including only output embedding parameters \[[16](#ref-porian2024resolving), [22](#ref-magnusson2025datadecide)\] under tied and untied settings.
I have started using non-embedding TPP, as most of the heavy modeling is done by the backbone (especially if the embeddings are tied) and including the embedding parameter count can skew the training horizon more with smaller models, but either should be fine as long as the TPP value is consistent.
Regardless, the FLOP calculation should include the output embedding parameter count.

</details>

I've discussed many aspects of architecture research in academia in this section, but I think it's fitting to loop back to the original point of the blog.
> More (academic) researchers should **report compute efficiency**.

Once the models are trained in a scaling-pilled way, calculating compute efficiency comes for free!
To really put my money where my mouth is, I decided to revisit one of my most recent papers, Mamba-3, and reproduce one of the results that was most intriguing to me.

### A personal compute efficiency example
In Mamba-3 \[[23](#ref-lahoti2026mamba3)\], we were able to show that the short convolution, a staple in most linear recurrent attention alternatives \[[24](#ref-dao2024mamba2), [25](#ref-yang2024gateddelta), [26](#ref-kimiteam2025kimilinear), [27](#ref-sun2024ttt)\], could be replaced quite well by a new discretization scheme combined with learnable biases applied on the C and B terms[^query-and-key].
I was personally really interested in how well the Mamba-3 BC bias replacement for the short convolution scaled alone[^oryx].

To this end, I trained three model variants: a vanilla Mamba-2 baseline, Mamba-2 without short conv, and Mamba-2 with BC bias in lieu of the short conv.
Models were trained at the 90M, 125M, 350M, and occasionally 760M scales (including embedding parameters) based on the hyperparameter and experimental setup used in our original paper \[[23](#ref-lahoti2026mamba3)\], and the 90M–350M models were used to fit our scaling curve.
TPP (non-embedding) was set to 20 and 40, and I ended up running experiments on FineWeb-Edu tokenized by both Llama-2 and Llama-3, since I was curious how a larger vocabulary might have impacted performance[^tokenizer].

{% include mamba-conv-chart.liquid %}

Here, we see that the BC bias can pretty reliably replace the short convolution across TPPs and tokenizers at around the 350M model range; however, it doesn't provide any modeling benefits over the short convolution.
The benefit of measuring compute efficiency across scales is to predict the potential of changes and make a decision whether or not to invest more resources into exploring further.
With just the 90M and 125M models, we see the positive trajectory of the BC bias, which would have led us to validate it at the 350M and 760M scales, reaching parity with the baseline.
As an aside, our results also display an interesting phenomenon where it seems like additional depth can mitigate the lack of a short temporal mixing mechanism (done via the BC bias or short convolution) better when training models with smaller vocabularies, as the compute efficiency of the no convolution variant improves across scale for the Llama-2 tokenized runs, while the Llama-3 tokenized runs somewhat plateau.

<details markdown="block">
<summary>Some caveats.</summary>

I will add some asterisks for these results: my main goal was to roughly satiate my curiosity and provide another demonstration of compute efficiency, so the exact scaling procedure leaves much to be desired.

The main confounder is that the hyperparameters for the baselines were not properly tuned and were just based on the Mamba-3 paper.
While the learning rates and the weight decay ($$\lambda=0.1$$) are all probably within reason, I think the global batch size used is probably quite off from the critical batch size, and the warmup used was probably longer than needed.
The hyperparameters were also kept the same at both 20 and 40 TPP.

The second confounder is that the quality of baseline scaling fit is not as robust as I would have liked, especially for the Llama-2 tokenized runs.
The Llama-3 tokenized fit was quite nice: our predictions were within 0.002% and 0.05% of the actual loss for 20 and 40 TPP 760M models, respectively.
The Llama-2 tokenized fit was not as nice, as the original fit had led to a nonsensical irreducible loss of $$E=0$$.
I tested a few interventions, and in the end, chose one that seemed reasonable, resulting in a 0.06% difference for the predicted vs actual loss[^irreducible-loss].

Ideally, I would've trained a couple more rungs of a ladder to help with the Llama-2 tokenized baseline fit and strengthen the Llama-3 fit [^small-models].
To really emphasize how important a proper fit is, the original Llama-2 fit with $$E=0$$ resulted in an ≈0.4% loss margin for the predicted 760M baseline Mamba-2 model.
While this might seem negligible, this difference corresponded to a compute efficiency of ≈0.93×, outside the range of noise (0.95×–1.05×).

</details>

## Some closing thoughts

If there's one thing you take away from this blog, it's that compute efficiency is a really effective metric to help evaluate scaling trends.
To use it properly, train models across scales with the same TPP to mitigate confounders.

There's no denying that the compute and resource gap between industry and academia has significantly widened in the past few years.
The massive buildup in industry has led to shifts in experimental protocol to focus more on elucidating scaling potential, and academia has been slow to adapt.
It's clear that scaling has led to many breakthroughs, and I believe that academic work (on architecture and pretraining) should align with current trends to continue to be impactful[^academic-scaling].
And while it is most likely infeasible for academia to adopt all industry standards, there are techniques, such as compute efficiency, that warrant consideration and utilization.

I'm unsure what modeling research both in industry and in academia will look like in the medium to long future.
But, a conversation is needed more than ever to define the balance and role of academia in the age of scaling to ensure academic research can still be impactful instead of being relegated to a novelty.

### Acknowledgements
Huge thanks to [Albert Gu](https://x.com/_albertgu), [Aditya Kusupati](https://adityakusupati.com), [Sasha Rush](https://rush-nlp.com), [Dan Zhang](https://x.com/DZhang50), [Michael Zhang](https://michaelzhang.xyz) (ordering based on last name) for their feedback on this blog.

## References
{:.no_toc}

1. {: #ref-gundlach2025originalgorithmicprogressai} Hans Gundlach, Alex Fogelson, Jayson Lynch, Ana Trisovic, Jonathan Rosenfeld, Anmol Sandhu, and Neil Thompson. [On the Origin of Algorithmic Progress in AI: Evidence from Language Model Pre-Training](https://arxiv.org/abs/2511.21622). arXiv:2511.21622, 2025.
2. {: #ref-microsoft2026mai} Microsoft AI Team. [MAI-Thinking-1: Building a Hill-Climbing Machine](https://microsoft.ai/pdf/mai-thinking-1.pdf). 2026.
3. {: #ref-reflection2026beam} Reflection Team. [Beam Model Technical Report](https://reflection.ai/documents/beam-model-tech-report). 2026.
4. {: #ref-hoffmann2022chinchilla} Jordan Hoffmann, Sebastian Borgeaud, Arthur Mensch, Elena Buchatskaya, Trevor Cai, Eliza Rutherford, Diego de Las Casas, Lisa Anne Hendricks, Johannes Welbl, Aidan Clark, Tom Hennigan, Eric Noland, Katie Millican, George van den Driessche, Bogdan Damoc, Aurelia Guy, Simon Osindero, Karen Simonyan, Erich Elsen, Jack W. Rae, Oriol Vinyals, and Laurent Sifre. [Training Compute-Optimal Large Language Models](https://arxiv.org/abs/2203.15556). arXiv:2203.15556, 2022.
5. {: #ref-pearce2024reconciling} Tim Pearce and Jinyeop Song. [Reconciling Kaplan and Chinchilla Scaling Laws](https://arxiv.org/abs/2406.12907). Transactions on Machine Learning Research, 2024.
6. {: #ref-sardana2024beyond} Nikhil Sardana, Jacob Portes, Sasha Doubov, and Jonathan Frankle. [Beyond Chinchilla-Optimal: Accounting for Inference in Language Model Scaling Laws](https://arxiv.org/abs/2401.00448). Proceedings of the 41st International Conference on Machine Learning, vol. 235, pp. 43445–43460, 2024.
7. {: #ref-grattafiori2024llama} Aaron Grattafiori, Abhimanyu Dubey, Abhinav Jauhri, Abhinav Pandey, Abhishek Kadian, Ahmad Al-Dahle, Aiesha Letman, Akhil Mathur, Alan Schelten, Alex Vaughan, et al. [The Llama 3 Herd of Models](https://arxiv.org/abs/2407.21783). arXiv preprint arXiv:2407.21783, 2024.
8. {: #ref-microsoft2026frontier} Microsoft AI. [Frontier Pre-training at Microsoft AI](https://microsoft.ai/pdf/Frontier-Pre-training-at-Microsoft-AI.pdf). 2026.
9. {: #ref-gadre2024reliable} Samir Yitzhak Gadre, Georgios Smyrnis, Vaishaal Shankar, Suchin Gururangan, Mitchell Wortsman, Rulin Shao, Jean Mercat, Alex Fang, Jeffrey Li, Sedrick Keh, Rui Xin, Marianna Nezhurina, Igor Vasiljevic, Jenia Jitsev, Luca Soldaini, Alexandros G. Dimakis, Gabriel Ilharco, Pang Wei Koh, Shuran Song, Thomas Kollar, Yair Carmon, Achal Dave, Reinhard Heckel, Niklas Muennighoff, and Ludwig Schmidt. [Language models scale reliably with over-training and on downstream tasks](https://arxiv.org/abs/2403.08540). arXiv:2403.08540, 2024.
10. {: #ref-ricursive2026ripple} Ricursive Intelligence. [Introducing Ripple-65B Preview, a Frontier Open-Weight Model](https://www.ricursive.com/ripple). 2026.
11. {: #ref-biderman2023pythia} Stella Biderman, Hailey Schoelkopf, Quentin Anthony, Herbie Bradley, Kyle O'Brien, Eric Hallahan, Mohammad Aflah Khan, Shivanshu Purohit, USVSN Sai Prashanth, Edward Raff, Aviya Skowron, Lintang Sutawika, and Oskar van der Wal. [Pythia: A Suite for Analyzing Large Language Models Across Training and Scaling](https://arxiv.org/abs/2304.01373). arXiv:2304.01373, 2023.
12. {: #ref-peng2023rwkv} Bo Peng, Eric Alcaide, Quentin Anthony, Alon Albalak, Samuel Arcadinho, Stella Biderman, Huanqi Cao, Xin Cheng, Michael Chung, Matteo Grella, et al. [RWKV: Reinventing RNNs for the Transformer Era](https://arxiv.org/abs/2305.13048). arXiv:2305.13048, 2023.
13. {: #ref-gu2023mamba} Albert Gu and Tri Dao. [Mamba: Linear-Time Sequence Modeling with Selective State Spaces](https://arxiv.org/abs/2312.00752). arXiv:2312.00752, 2023.
14. {: #ref-sun2023retentive} Yutao Sun, Li Dong, Shaohan Huang, Shuming Ma, Yuqing Xia, Jilong Xue, Jianyong Wang, and Furu Wei. [Retentive Network: A Successor to Transformer for Large Language Models](https://arxiv.org/abs/2307.08621). arXiv:2307.08621, 2023.
15. {: #ref-hernandez2022repeateddata} Danny Hernandez, Tom Brown, Tom Conerly, Nova DasSarma, Dawn Drain, Sheer El-Showk, Nelson Elhage, Zac Hatfield-Dodds, Tom Henighan, Tristan Hume, Scott Johnston, Ben Mann, Chris Olah, Catherine Olsson, Dario Amodei, Nicholas Joseph, Jared Kaplan, and Sam McCandlish. [Scaling Laws and Interpretability of Learning from Repeated Data](https://arxiv.org/abs/2205.10487). arXiv:2205.10487, 2022.
16. {: #ref-porian2024resolving} Tomer Porian, Mitchell Wortsman, Jenia Jitsev, Ludwig Schmidt, and Yair Carmon. [Resolving Discrepancies in Compute-Optimal Scaling of Language Models](https://arxiv.org/abs/2406.19146). arXiv:2406.19146, 2024.
17. {: #ref-anil2023palm2} Rohan Anil, Andrew M. Dai, Orhan Firat, Melvin Johnson, Dmitry Lepikhin, Alexandre Passos, Siamak Shakeri, Emanuel Taropa, Paige Bailey, Zhifeng Chen, et al. [PaLM 2 Technical Report](https://arxiv.org/abs/2305.10403). arXiv:2305.10403, 2023.
18. {: #ref-portes2025retrieval} Jacob Portes, Connor Jennings, Erica Ji Yuen, Sasha Doubov, and Michael Carbin. [Retrieval Capabilities of Large Language Models Scale with Pretraining FLOPs](https://arxiv.org/abs/2508.17400). arXiv:2508.17400, 2025.
19. {: #ref-li2024datacomp} Jeffrey Li, Alex Fang, Georgios Smyrnis, Maor Ivgi, Matt Jordan, Samir Gadre, Hritik Bansal, Etash Guha, Sedrick Keh, Kushal Arora, et al. [DataComp-LM: In search of the next generation of training sets for language models](https://arxiv.org/abs/2406.11794). arXiv:2406.11794, 2024.
20. {: #ref-ferbach2026logarithmic} Damien Ferbach, Courtney Paquette, Gauthier Gidel, Katie Everett, and Elliot Paquette. [Logarithmic-time Schedules for Scaling Language Models with Momentum](https://arxiv.org/abs/2602.05298). arXiv:2602.05298, 2026.
21. {: #ref-hu2024minicpm} Shengding Hu, Yuge Tu, Xu Han, Chaoqun He, Ganqu Cui, Xiang Long, Zhi Zheng, Yewei Fang, Yuxiang Huang, Weilin Zhao, et al. [MiniCPM: Unveiling the Potential of Small Language Models with Scalable Training Strategies](https://arxiv.org/abs/2404.06395). arXiv:2404.06395, 2024.
22. {: #ref-magnusson2025datadecide} Ian Magnusson, Nguyen Tai, Ben Bogin, David Heineman, Jena D. Hwang, Luca Soldaini, Akshita Bhagia, Jiacheng Liu, Dirk Groeneveld, Oyvind Tafjord, Noah A. Smith, Pang Wei Koh, and Jesse Dodge. [DataDecide: How to Predict Best Pretraining Data with Small Experiments](https://arxiv.org/abs/2504.11393). arXiv:2504.11393, 2025.
23. {: #ref-lahoti2026mamba3} Aakash Lahoti, Kevin Y. Li, Berlin Chen, Caitlin Wang, Aviv Bick, J. Zico Kolter, Tri Dao, and Albert Gu. [Mamba-3: Improved Sequence Modeling using State Space Principles](https://arxiv.org/abs/2603.15569). International Conference on Learning Representations, 2026.
24. {: #ref-dao2024mamba2} Tri Dao and Albert Gu. [Transformers are SSMs: Generalized Models and Efficient Algorithms Through Structured State Space Duality](https://arxiv.org/abs/2405.21060). arXiv:2405.21060, 2024.
25. {: #ref-yang2024gateddelta} Songlin Yang, Jan Kautz, and Ali Hatamizadeh. [Gated Delta Networks: Improving Mamba2 with Delta Rule](https://arxiv.org/abs/2412.06464). arXiv:2412.06464, 2024.
26. {: #ref-kimiteam2025kimilinear} Kimi Team, Yu Zhang, Zongyu Lin, Xingcheng Yao, Jiaxi Hu, Fanqing Meng, Chengyin Liu, Xin Men, Songlin Yang, Zhiyuan Li, et al. [Kimi Linear: An Expressive, Efficient Attention Architecture](https://arxiv.org/abs/2510.26692). arXiv:2510.26692, 2025.
27. {: #ref-sun2024ttt} Yu Sun, Xinhao Li, Karan Dalal, Jiarui Xu, Arjun Vikram, Genghan Zhang, Yann Dubois, Xinlei Chen, Xiaolong Wang, Sanmi Koyejo, Tatsunori Hashimoto, and Carlos Guestrin. [Learning to (Learn at Test Time): RNNs with Expressive Hidden States](https://arxiv.org/abs/2407.04620). arXiv:2407.04620, 2024.
28. {: #ref-li2026multimixer} Kevin Y. Li, Asher Trockman, Ananda Theertha Suresh, and Ziteng Sun. [Multi-Mixer Models: Flexible Sequence Modeling with Shared Representations](https://arxiv.org/abs/2605.28769). arXiv:2605.28769, 2026.
{:.post-references}

## Footnotes
{:.no_toc}

[^proposal]: If you are reading this, I have passed.

[^sydney]: You can, however, find me in Sydney for NeurIPS, where I'll be more than happy to divulge them.

[^pretraining-loss]: Because we are discussing pretraining, the usual *one true metric* is pretraining loss. However, there are some caveats to this that I will discuss later.

[^mfu]: Model FLOPs utilization.

[^mai-tokens]: Based on final 50T tokens at 80B active parameters.

[^ripple-plot]: Maybe a skill issue on my end ¯\\\_(ツ)\_/¯.

[^olmo-fit]: I didn't use the OLMo 3 runs as the baseline on purpose, as they gave a poor fit. This might be due to the non-optimal training hyperparameters: something the Ricursive blog alludes to based on the batch size and learning rate adjustments made between OLMo 3 and v1.0.

[^huber-loss]: We fit the curve using Huber loss with L-BFGS-B.

[^mamba-scaling]: Mamba-1 included scaling law plots in addition to the main 300B token evaluation, but in general, I would argue that these large pretrains are the main centerpiece.

[^fixed-token-budget]: Unless the plan is to keep the token budget constant across all ladders, including the final model. I would imagine this would provide some predictability at the cost of being extremely wasteful, breaking the whole point of scaling ladders!

[^compute-scale]: For now, I think maintaining current training procedures makes sense unless works come out that clearly show trends established in "academic" settings do not transfer at all to "frontier" settings, excluding scale.

[^query-and-key]: The query and key terms, analogously.

[^oryx]: I personally know that the BC bias could pretty consistently replace the short conv, as I spent a couple weeks using it to test some more computation-efficient Transformer pretraining ideas for Oryx \[[28](#ref-li2026multimixer)\] (although it never made it into the final paper).

[^tokenizer]: Looking back, I probably could've put this compute to better use, as my Oryx work used the GPT-2 BPE tokenizer.

[^irreducible-loss]: I ended up retrofitting the irreducible losses for the Llama-2 three-run fit to those determined by fitting on all four points. The numbers were more reasonable, around 0.5–0.6, so I stuck with them, albeit against best practice.

[^small-models]: It might have been possible to train models smaller than 90M, but I've heard conflicting anecdotes on whether models smaller than 125M help or hurt scaling curve fitting.

[^academic-scaling]: This is not to say that academia has forgone scaling entirely. Papers still train from 125M to 1.3B to demonstrate performance across model sizes; however, existing setups have large confounders as covered earlier.
