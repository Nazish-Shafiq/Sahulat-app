const asyncHandler = require("../utils/asyncHandler");
const walletService = require("../services/walletService");
const { getPagination, setPaginationHeaders } = require("../utils/queryParams");

const getBalance = asyncHandler(async (req, res) => {
  const { wallet } = await walletService.getCustomerWallet(req.user._id);
  res.status(200).json({ success: true, message: "Wallet balance retrieved", data: { balancePKR: wallet.balancePKR, currency: wallet.currency } });
});

const getTransactions = asyncHandler(async (req, res) => {
  const pagination = getPagination(req.query, { defaultLimit: 100 });
  const result = await walletService.getTransactions(req.user._id, pagination);
  setPaginationHeaders(res, result);
  res.status(200).json({ success: true, message: "Wallet transactions retrieved", data: { wallet: result.wallet, transactions: result.transactions } });
});

const creditCustomerWallet = asyncHandler(async (req, res) => {
  const result = await walletService.creditCustomerWallet(
    req.user._id,
    req.params.customerId,
    req.body.amountPKR,
    req.body.reason,
    req.get("Idempotency-Key")
  );
  res.status(result.duplicate ? 200 : 201).json({
    success: true,
    message: result.duplicate ? "Wallet credit already applied" : "Wallet credited",
    data: { wallet: result.wallet, transaction: result.transaction }
  });
});

module.exports = { getBalance, getTransactions, creditCustomerWallet };
