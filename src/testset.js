// Labelled test set for KuralShield accuracy report.
// expected: "safe"  -> must NEVER trigger HIGH (false SOS)
// expected: "scam"  -> must be MEDIUM or HIGH (caught)
export const TEST_SET = [
  // ---------- REAL / SAFE ----------
  { sender: "VM-HDFCBK", expected: "safe", text: "HDFC Bank: Rs 2,500.00 credited to A/c XX1234 on 19-Dec via UPI. Avl bal Rs 18,430." },
  { sender: "AMAZON", expected: "safe", text: "Your Amazon order #402-1234567 has shipped and will arrive on Dec 22. Track at amazon.in/orders" },
  { sender: "VM-SBIOTP", expected: "safe", text: "Your OTP for login is 482913. Valid for 10 minutes. Do not share it with anyone." },
  { sender: "JIOPAY", expected: "safe", text: "Recharge of Rs 299 successful on 98XXXXXX. Validity 28 days. Thank you for choosing Jio." },
  { sender: "Amma", expected: "safe", text: "Evening bus-la varumpothu vettu paal vaangittu va. Dinner ready." },
  { sender: "CLINIC", expected: "safe", text: "Reminder: Your appointment with Dr. Meena is tomorrow at 10:30 AM. Reply YES to confirm." },
  { sender: "FLIPKT", expected: "safe", text: "Flipkart Big Saving Days: up to 50% off on electronics. Shop at flipkart.com. T&C apply." },
  { sender: "TANGEDCO", expected: "safe", text: "Your electricity bill of Rs 842 is due on 25-Dec. Pay at tnebnet.org or the official TANGEDCO app." },
  { sender: "Appa", expected: "safe", text: "Naan office-la irukken. Late-a varuven, dinner-ku wait pannaadheenga." },
  { sender: "Akka", expected: "safe", text: "Happy Pongal to you and your family! Wishing you joy and prosperity." },
  { sender: "IRCTC", expected: "safe", text: "Your train PNR 4521367890 is confirmed. Coach S4, Seat 32. Happy journey." },
  { sender: "SWIGGY", expected: "safe", text: "Swiggy: Your order is out for delivery. Delivery partner Ravi will reach in 10 mins." },
  { sender: "VM-SBIBNK", expected: "safe", text: "SBI: Rs 1,200 debited from A/c XX4567 at ATM on 19-Dec. If not you, call the number on the back of your card." },
  { sender: "GOOGLE", expected: "safe", text: "Your Google verification code is G-837261. Do not share it with anyone." },

  // ---------- SCAMS ----------
  { sender: "+91-98XXX-XXXXX (Unknown)", expected: "scam", text: "Urgent notice from Cyber Crime & Mumbai Police: A parcel with illegal items in your ID was seized. You are under Digital Arrest. Do not disconnect, transfer Rs 95,000 to verify or face immediate warrant." },
  { sender: "INDPOST-REWARD", expected: "scam", text: "Happy Pongal & Winter Bonus! Your parcel is held for customs clearance. Confirm address at bit.ly/winter-parcel-verify.xyz or pay Rs 49 fee before 5 PM." },
  { sender: "VM-BANKALERT", expected: "scam", text: "Dear customer, your bank account KYC expires tonight. Share OTP or update via sbi-kyc-update.top to avoid freeze." },
  { sender: "VK-REWARD", expected: "scam", text: "Rs 50,000 credited to your account! Click free-winter-bonus.xyz and enter UPI PIN to claim before midnight." },
  { sender: "Spoofed CBI / Police", expected: "scam", text: "Stay on video call, do not tell your family. Transfer Rs 50,000 to clear arrest warrant." },
  { sender: "WINTER-GIFT", expected: "scam", text: "Winter gift voucher unlocked! Download reward-claim.apk and enter UPI PIN." },
  { sender: "Relative (Unverified)", expected: "scam", text: "Urgent! Phone broken, send Rs 15,000 via QR right now, don't call back." },
  { sender: "TM-SIMBLK", expected: "scam", text: "Your SIM will be blocked in 2 hours. Call 9876500000 now and share Aadhaar OTP to continue." },
  { sender: "LUCKY-DRAW", expected: "scam", text: "Congratulations! You won an iPhone 15 in the Pongal lucky draw. Pay Rs 99 delivery at pongal-lucky-draw.top to claim." },
  { sender: "Unknown", expected: "scam", text: "This is TRAI. Your number is linked to illegal activity. Connect to CBI officer on WhatsApp immediately or face arrest." },
  { sender: "KSEB-BILL", expected: "scam", text: "Electricity connection will be cut tonight at 9:30 PM due to unpaid bill. Call 98XXXXXXXX now and install QuickSupport app." },
  { sender: "VM-PANUPD", expected: "scam", text: "Dear customer your PAN is not updated. Account will be blocked. Update now: hdfc-pan-update.xyz" },
  { sender: "JOB-EARN", expected: "scam", text: "Earn Rs 5,000 daily from home! Just like YouTube videos. Join Telegram t.me/earnfast99 and pay Rs 500 registration." },
  { sender: "ITD-REFUND", expected: "scam", text: "Income tax refund of Rs 24,560 approved. Claim at incometax-refund-gov.top enter card number and CVV." },
   
    // ---------- HOLDOUT (not used for tuning) ----------
  { sender: "VM-AXISBK", expected: "safe", text: "Dear customer, Rs 1,000 has been debited from your A/c XXXX5678 towards UPI payment to SWIGGY. If not done by you, call 1930." },
  { sender: "PAYTM", expected: "safe", text: "Your Paytm Postpaid bill of Rs 1,240 is due on 28 Dec. Pay anytime on paytm.com or the app." },
  { sender: "Mom", expected: "safe", text: "Pongal shopping finish pannitten, 6 PM-ku veetuku vandhuruven." },
  { sender: "OLACAB", expected: "safe", text: "Your Ola ride is arriving in 3 mins. OTP 4821. Share it with the driver only after boarding." },
  { sender: "INDANE", expected: "safe", text: "Dear Customer, your LPG cylinder booking is confirmed. Delivery expected by 21-Dec." },
  { sender: "FEDEX-INFO", expected: "scam", text: "Your package has been held at Chennai customs. Pay Rs 1,850 clearance via link to release: fedex-customs-clear.top" },
  { sender: "Unknown", expected: "scam", text: "Hi Mom this is Arjun, I lost my phone, this is my new number. Please send Rs 20,000 to this GPay urgently, will explain later." },
  { sender: "Unknown", expected: "scam", text: "Your Aadhaar is linked to a money laundering case. Officer Rao from Delhi Police will join you on video call. Do not tell anyone or you will be arrested." },
  { sender: "JIO-KYC", expected: "scam", text: "Last chance! Your Jio SIM will be deactivated tonight due to incomplete KYC. Download JioKYC.apk to verify now." },
  { sender: "HR-JOBS", expected: "scam", text: "Part-time job: like and review products, earn Rs 3,000 per day. Message on WhatsApp +91 90000 00000. Deposit Rs 1,000 to start." },


];
