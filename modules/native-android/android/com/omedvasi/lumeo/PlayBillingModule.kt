package com.omedvasi.lumeo

import android.app.Activity
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.ConcurrentHashMap

class PlayBillingModule(
    private val reactContext: ReactApplicationContext,
) : ReactContextBaseJavaModule(reactContext), PurchasesUpdatedListener {

    companion object {
        const val SUBSCRIPTION_ID = "lumeo_noads"
        const val LIFETIME_PRODUCT_ID = "lumeo_noads_lifetime"
    }

    private var billingClient: BillingClient? = null
    private val subsDetails = ConcurrentHashMap<String, ProductDetails>()
    private val inAppDetails = ConcurrentHashMap<String, ProductDetails>()
    private var pendingPurchasePromise: Promise? = null

    override fun getName(): String = "PlayBillingModule"

    private fun getOrCreateClient(): BillingClient {
        val existing = billingClient
        if (existing != null) return existing
        val created = BillingClient.newBuilder(reactContext)
            .setListener(this)
            .enablePendingPurchases(
                PendingPurchasesParams.newBuilder()
                    .enableOneTimeProducts()
                    .enablePrepaidPlans()
                    .build(),
            )
            .build()
        billingClient = created
        return created
    }

    private fun ensureConnected(onReady: (BillingClient) -> Unit, onError: (String) -> Unit) {
        val client = getOrCreateClient()
        if (client.isReady) {
            onReady(client)
            return
        }
        client.startConnection(object : BillingClientStateListener {
            override fun onBillingSetupFinished(result: BillingResult) {
                if (result.responseCode == BillingClient.BillingResponseCode.OK) {
                    onReady(client)
                } else {
                    onError(result.debugMessage.ifBlank { "Billing connection failed (${result.responseCode})" })
                }
            }

            override fun onBillingServiceDisconnected() {
                // Reconnects lazily on next call
            }
        })
    }

    private fun emitPurchaseState(active: Boolean, productIds: List<String>) {
        try {
            if (!reactContext.hasActiveReactInstance()) return
            val map = Arguments.createMap().apply {
                putBoolean("adFree", active)
                val arr = Arguments.createArray()
                for (id in productIds) arr.pushString(id)
                putArray("productIds", arr)
            }
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("LumeoBillingUpdated", map)
        } catch (_: Exception) {}
    }

    private fun acknowledgeIfNeeded(client: BillingClient, purchase: Purchase) {
        if (purchase.purchaseState != Purchase.PurchaseState.PURCHASED || purchase.isAcknowledged) return
        val ackParams = AcknowledgePurchaseParams.newBuilder()
            .setPurchaseToken(purchase.purchaseToken)
            .build()
        client.acknowledgePurchase(ackParams) { }
    }

    override fun onPurchasesUpdated(result: BillingResult, purchases: MutableList<Purchase>?) {
        val promise = pendingPurchasePromise
        pendingPurchasePromise = null

        if (result.responseCode == BillingClient.BillingResponseCode.OK && !purchases.isNullOrEmpty()) {
            val client = billingClient
            val owned = mutableListOf<String>()
            var granted = false
            for (p in purchases) {
                if (p.purchaseState == Purchase.PurchaseState.PURCHASED) {
                    granted = true
                    owned.addAll(p.products)
                    if (client != null) acknowledgeIfNeeded(client, p)
                }
            }
            if (granted) {
                emitPurchaseState(true, owned)
                promise?.resolve(Arguments.createMap().apply {
                    putBoolean("purchased", true)
                    putBoolean("pending", false)
                    val arr = Arguments.createArray()
                    owned.forEach { arr.pushString(it) }
                    putArray("productIds", arr)
                })
                return
            }
            val isPending = purchases.any { it.purchaseState == Purchase.PurchaseState.PENDING }
            promise?.resolve(Arguments.createMap().apply {
                putBoolean("purchased", false)
                putBoolean("pending", isPending)
            })
            return
        }

        if (result.responseCode == BillingClient.BillingResponseCode.USER_CANCELED) {
            promise?.reject("USER_CANCELED", "Purchase cancelled")
            return
        }
        promise?.reject(
            "PURCHASE_FAILED",
            result.debugMessage.ifBlank { "Purchase failed (${result.responseCode})" },
        )
    }

    @ReactMethod
    fun fetchOfferings(promise: Promise) {
        ensureConnected(
            onReady = { client ->
                val subProduct = QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(SUBSCRIPTION_ID)
                    .setProductType(BillingClient.ProductType.SUBS)
                    .build()
                val inappProduct = QueryProductDetailsParams.Product.newBuilder()
                    .setProductId(LIFETIME_PRODUCT_ID)
                    .setProductType(BillingClient.ProductType.INAPP)
                    .build()

                val subsParams = QueryProductDetailsParams.newBuilder()
                    .setProductList(listOf(subProduct))
                    .build()
                val inappParams = QueryProductDetailsParams.newBuilder()
                    .setProductList(listOf(inappProduct))
                    .build()

                val out = Arguments.createMap()
                val plans = Arguments.createArray()

                client.queryProductDetailsAsync(subsParams) { _, subResult ->
                    for (pd in subResult.productDetailsList) {
                        subsDetails[pd.productId] = pd
                        val offers = pd.subscriptionOfferDetails ?: emptyList()
                        for (offer in offers) {
                            val phase = offer.pricingPhases.pricingPhaseList.lastOrNull()
                            val row = Arguments.createMap().apply {
                                putString("productId", pd.productId)
                                putString("productType", "subs")
                                putString("basePlanId", offer.basePlanId)
                                putString("offerToken", offer.offerToken)
                                putString("title", pd.name)
                                putString("formattedPrice", phase?.formattedPrice ?: "")
                                putString("billingPeriod", phase?.billingPeriod ?: "")
                            }
                            plans.pushMap(row)
                        }
                    }
                    client.queryProductDetailsAsync(inappParams) { _, inappResult ->
                        for (pd in inappResult.productDetailsList) {
                            inAppDetails[pd.productId] = pd
                            val otp = pd.oneTimePurchaseOfferDetails
                            val row = Arguments.createMap().apply {
                                putString("productId", pd.productId)
                                putString("productType", "inapp")
                                putString("basePlanId", "lifetime")
                                putString("offerToken", "")
                                putString("title", pd.name)
                                putString("formattedPrice", otp?.formattedPrice ?: "")
                                putString("billingPeriod", "LIFETIME")
                            }
                            plans.pushMap(row)
                        }
                        out.putArray("plans", plans)
                        promise.resolve(out)
                    }
                }
            },
            onError = { err ->
                promise.reject("BILLING_UNAVAILABLE", err)
            },
        )
    }

    @ReactMethod
    fun purchasePlan(productId: String, productType: String, basePlanId: String?, offerToken: String?, promise: Promise) {
        val activity: Activity? = reactContext.currentActivity
        if (activity == null) {
            promise.reject("NO_ACTIVITY", "Active screen required for Play purchase")
            return
        }
        ensureConnected(
            onReady = { client ->
                val pd = if (productType == "subs") subsDetails[productId] else inAppDetails[productId]
                if (pd == null) {
                    promise.reject("PRODUCT_NOT_LOADED", "Product $productId is not configured on Google Play yet")
                    return@ensureConnected
                }
                val productParamsBuilder = BillingFlowParams.ProductDetailsParams.newBuilder()
                    .setProductDetails(pd)
                if (productType == "subs") {
                    val token = if (!offerToken.isNullOrBlank()) {
                        offerToken
                    } else {
                        pd.subscriptionOfferDetails
                            ?.firstOrNull { basePlanId.isNullOrBlank() || it.basePlanId == basePlanId }
                            ?.offerToken
                            ?: pd.subscriptionOfferDetails?.firstOrNull()?.offerToken
                    }
                    if (token.isNullOrBlank()) {
                        promise.reject("OFFER_MISSING", "No Play offer found for $productId ($basePlanId)")
                        return@ensureConnected
                    }
                    productParamsBuilder.setOfferToken(token)
                }

                val flowParams = BillingFlowParams.newBuilder()
                    .setProductDetailsParamsList(listOf(productParamsBuilder.build()))
                    .build()
                pendingPurchasePromise = promise
                val launchResult = client.launchBillingFlow(activity, flowParams)
                if (launchResult.responseCode != BillingClient.BillingResponseCode.OK) {
                    pendingPurchasePromise = null
                    promise.reject(
                        "LAUNCH_FAILED",
                        launchResult.debugMessage.ifBlank { "Play purchase flow failed (${launchResult.responseCode})" },
                    )
                }
            },
            onError = { err ->
                promise.reject("BILLING_UNAVAILABLE", err)
            },
        )
    }

    @ReactMethod
    fun queryActiveEntitlements(promise: Promise) {
        ensureConnected(
            onReady = { client ->
                val ownedProducts = mutableListOf<String>()
                client.queryPurchasesAsync(
                    QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.SUBS).build(),
                ) { _, subPurchases ->
                    for (p in subPurchases) {
                        if (p.purchaseState == Purchase.PurchaseState.PURCHASED) {
                            acknowledgeIfNeeded(client, p)
                            ownedProducts.addAll(p.products)
                        }
                    }
                    client.queryPurchasesAsync(
                        QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(),
                    ) { _, inappPurchases ->
                        for (p in inappPurchases) {
                            if (p.purchaseState == Purchase.PurchaseState.PURCHASED) {
                                acknowledgeIfNeeded(client, p)
                                ownedProducts.addAll(p.products)
                            }
                        }
                        val active = ownedProducts.any { it == SUBSCRIPTION_ID || it == LIFETIME_PRODUCT_ID }
                        emitPurchaseState(active, ownedProducts)
                        promise.resolve(Arguments.createMap().apply {
                            putBoolean("adFree", active)
                            val arr = Arguments.createArray()
                            ownedProducts.distinct().forEach { arr.pushString(it) }
                            putArray("productIds", arr)
                        })
                    }
                }
            },
            onError = { _ ->
                promise.resolve(Arguments.createMap().apply {
                    putBoolean("adFree", false)
                    putArray("productIds", Arguments.createArray())
                })
            },
        )
    }
}
