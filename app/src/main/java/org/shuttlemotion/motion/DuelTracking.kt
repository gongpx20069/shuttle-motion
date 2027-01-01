package org.shuttlemotion.motion

// Camera coordinates are unmirrored. Reject ambiguous positions instead of sharing a detector.
internal fun duelSlots(centers: List<Float>): List<Int?> = listOf(
    centers.indices.singleOrNull { centers[it] in .55f..1f },
    centers.indices.singleOrNull { centers[it] in 0f..0.45f },
)

internal class DuelPresence {
    private var since: Long? = null
    private var lastSeen = 0L
    var ready = false
        private set

    fun update(bothVisible: Boolean, ms: Long): Boolean {
        val previous = ready
        if (bothVisible) {
            val start = since ?: ms.also { since = it }
            lastSeen = ms
            if (ms - start >= 500) ready = true
        } else if (!ready || ms - lastSeen >= 500) {
            since = null
            ready = false
        }
        return previous != ready
    }
}
