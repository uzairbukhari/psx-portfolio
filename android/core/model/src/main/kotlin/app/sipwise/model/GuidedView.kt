package app.sipwise.model

import kotlinx.serialization.Serializable

@Serializable
data class GuidedStreak(
    val current: Int = 0,
    val longest: Int = 0,
    val monthsActive: Int = 0,
    val thisMonthDone: Boolean = false,
    val monthsSince: Int = 0,
)

@Serializable
data class GuidedMonth(val month: String, val label: String, val done: Boolean, val current: Boolean)

@Serializable
data class GuidedCompletion(val average: Double? = null, val months: Int = 0)

@Serializable
data class GuidedBucket(
    val key: String,
    val label: String,
    val role: String = "",
    val value: Double = 0.0,
    val share: Double = 0.0,
    val assumed: Boolean = false,
)

@Serializable
data class GuidedOver(val name: String, val ticker: String = "", val share: Double = 0.0, val drop: Double = 0.0)

@Serializable
data class GuidedUnder(val name: String, val ticker: String = "", val share: Double = 0.0)

@Serializable
data class GuidedConcentration(val over: List<GuidedOver> = emptyList(), val under: List<GuidedUnder> = emptyList())

@Serializable
data class GuidedHedge(val share: Double = 0.0, val status: String = "in", val min: Int = 10, val max: Int = 20)

@Serializable
data class GuidedStep(val reached: Double? = null, val next: Double? = null, val progress: Double = 0.0)

/** `guided.view`: the beginner Insights cards, worked out on the phone. */
@Serializable
data class GuidedView(
    val asOf: String = "",
    val total: Double = 0.0,
    val streak: GuidedStreak = GuidedStreak(),
    val strip: List<GuidedMonth> = emptyList(),
    val completion: GuidedCompletion = GuidedCompletion(),
    val buckets: List<GuidedBucket> = emptyList(),
    val concentration: GuidedConcentration = GuidedConcentration(),
    val hedge: GuidedHedge = GuidedHedge(),
    val step: GuidedStep = GuidedStep(),
)
