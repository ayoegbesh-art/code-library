import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import {
  doc,
  getDoc,
  updateDoc,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { db, auth } from "../firebase";
import PageHeader from "../Components/PageHeader";
import { SAMPLE_BOOKS } from "../bookData";

type BookDetail = {
  title: string;
  author: string;
  description?: string;
  available: boolean;
  deliveryMethod?: string;
  deliveryAddress?: string;
  dueDate?: string;
  borrowedBy?: string;
  borrowedByUid?: string;
  reservedBy?: string;
  reservedByEmail?: string;
  reservedByUid?: string;
  reservationFee?: number;
};
const RESERVATION_FEE = 5.00;
const LATE_FEE_PER_DAY = 1.00;

export default function BookDetailsScreen() {
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  const [book, setBook] = useState<BookDetail | null>(null);
  const [deliveryMethod, setDeliveryMethod] =
    useState<"Library Pickup" | "Home Delivery">("Library Pickup");
  const [homeAddress, setHomeAddress] = useState("");
  const [loading, setLoading] = useState(true);

  const [currentUserEmail, setCurrentUserEmail] = useState<string | null>(
    auth.currentUser?.email ?? null
  );
  const [currentUserUid, setCurrentUserUid] = useState<string | null>(
    auth.currentUser?.uid ?? null
  );

  const isSampleBook = id?.startsWith("sample-") ?? false;

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUserEmail(user?.email ?? null);
      setCurrentUserUid(user?.uid ?? null);
      setHomeAddress("");

      if (user) {
        try {
          const userSnapshot = await getDoc(doc(db, "users", user.uid));

          if (userSnapshot.exists()) {
            setHomeAddress(userSnapshot.data().homeAddress || "");
          }
        } catch (error) {
          console.log("Error loading registered address:", error);
        }
      }
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function fetchBook() {
      if (!id) {
        setLoading(false);
        return;
      }

      try {
        if (isSampleBook) {
          const index = Number(id.replace("sample-", ""));
          const sample = SAMPLE_BOOKS[index];

          if (sample && !cancelled) {
            setBook({ ...sample });
          }
        } else {
          const snap = await getDoc(doc(db, "books", id));

          if (snap.exists() && !cancelled) {
            setBook(snap.data() as BookDetail);
          }
        }
      } catch (error) {
        console.log("Error loading book details:", error);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    fetchBook();

    return () => {
      cancelled = true;
    };
  }, [id, isSampleBook]);

  function getSevenDayDueDate(): string {
    const due = new Date();
    due.setDate(due.getDate() + 7);
    return due.toISOString().split("T")[0];
  }

  async function handleBorrow() {
    if (!id || !book) {
      Alert.alert("Error", "Book details could not be found.");
      return;
    }

    const user = auth.currentUser;

    if (!user?.email) {
      Alert.alert("Login required", "Please log in before borrowing a book.");
      return;
    }

    if (isSampleBook) {
      Alert.alert(
        "Sample book",
        "This sample book must be saved in Firebase before it can be borrowed."
      );
      return;
    }

    if (!book.available) {
      Alert.alert("Unavailable", "This book is already on loan.");
      return;
    }

    if (deliveryMethod === "Home Delivery" && !homeAddress.trim()) {
      Alert.alert(
        "Home address required",
        "Please add your home address in your Profile before choosing Home Delivery."
      );
      return;
    }

    const dueDate = getSevenDayDueDate();
    const deliveryAddress =
      deliveryMethod === "Home Delivery" ? homeAddress.trim() : "";

    try {
      await updateDoc(doc(db, "books", id), {
        available: false,
        deliveryMethod,
        deliveryAddress,
        borrowedBy: user.email,
        borrowedByUid: user.uid,
        dueDate,
        lateFeePerDay: LATE_FEE_PER_DAY,
      });

      setBook({
        ...book,
        available: false,
        deliveryMethod,
        deliveryAddress,
        borrowedBy: user.email,
        borrowedByUid: user.uid,
        dueDate,
      });

      Alert.alert(
        "Book borrowed successfully",
        `Account: ${user.email}\nDelivery: ${deliveryMethod}${
          deliveryAddress ? `\nHome address: ${deliveryAddress}` : ""
        }\nLoan period: 7 days\nDue date: ${dueDate}\nLate fee: €${LATE_FEE_PER_DAY.toFixed(2)} per day overdue`
      );
    } catch (error: any) {
      console.log("Borrow error:", error);

      Alert.alert(
        "Borrowing failed",
        `${error?.code ?? "Error"}: ${error?.message ?? "Please try again."}`
      );
    }
  }

  async function handleReserve() {
    if (!id || !book) return;

    const user = auth.currentUser;

    if (!user?.email) {
      Alert.alert(
        "Login required",
        "Please log in before reserving a book."
      );
      return;
    }

    if (isSampleBook) {
      Alert.alert(
        "Sample book",
        "This sample book must be saved in Firebase before it can be reserved."
      );
      return;
    }

    if (book.reservedByUid) {
      Alert.alert(
        "Already reserved",
        `This book has already been reserved by ${book.reservedByEmail || book.reservedBy || "another member"}.`
      );
      return;
    }

    try {
      await updateDoc(doc(db, "books", id), {
        reservedBy: user.email,
        reservedByEmail: user.email,
        reservedByUid: user.uid,
        reservationFee: RESERVATION_FEE,
      });

      setBook({
        ...book,
        reservedBy: user.email,
        reservedByEmail: user.email,
        reservedByUid: user.uid,
        reservationFee: RESERVATION_FEE,
      });

      Alert.alert(
        "Book reserved",
        `Reserved by: ${user.email}\nReservation fee: €${RESERVATION_FEE.toFixed(2)}`
      );
    } catch (error: any) {
      console.log("Reservation error:", error);
      Alert.alert(
        "Error",
        `${error?.code ?? "Error"}: ${error?.message ?? "Could not reserve book."}`
      );
    }
  }

  return (
    <View style={styles.container}>
      <PageHeader title="Book Details" />

      <View style={styles.body}>
        {loading ? (
          <Text>Loading details...</Text>
        ) : !book ? (
          <Text>Book not found.</Text>
        ) : (
          <View style={styles.card}>
            <Text style={styles.title}>{book.title}</Text>
            <Text style={styles.author}>By {book.author}</Text>

            <Text style={styles.description}>
              {book.description ||
                "A popular title available in the ConnectLibrary collection."}
            </Text>

            <Text
              style={[
                styles.status,
                { color: book.available ? "#2E7D32" : "#D32F2F" },
              ]}
            >
              {book.available ? "Available to borrow" : "Currently on loan"}
            </Text>

            {book.available ? (
              <>
                <Text style={styles.label}>
                  Choose how to receive this book:
                </Text>

                <View style={styles.row}>
                  <Pressable
                    style={[
                      styles.choiceBtn,
                      deliveryMethod === "Library Pickup" &&
                        styles.choiceSelected,
                    ]}
                    onPress={() => setDeliveryMethod("Library Pickup")}
                  >
                    <Text
                      style={[
                        styles.choiceText,
                        deliveryMethod === "Library Pickup" &&
                          styles.choiceTextSelected,
                      ]}
                    >
                      Library Pickup
                    </Text>
                  </Pressable>

                  <Pressable
                    style={[
                      styles.choiceBtn,
                      deliveryMethod === "Home Delivery" &&
                        styles.choiceSelected,
                    ]}
                    onPress={() => setDeliveryMethod("Home Delivery")}
                  >
                    <Text
                      style={[
                        styles.choiceText,
                        deliveryMethod === "Home Delivery" &&
                          styles.choiceTextSelected,
                      ]}
                    >
                      Home Delivery
                    </Text>
                  </Pressable>
                </View>

                {deliveryMethod === "Home Delivery" && (
                  <View style={styles.addressBox}>
                    <Text style={styles.label}>Registered home address</Text>
                    {homeAddress ? (
                      <TextInput
                        style={styles.addressInput}
                        value={homeAddress}
                        editable={false}
                        multiline
                      />
                    ) : (
                      <Text style={styles.addressWarning}>
                        No home address found. Please add one in your Profile.
                      </Text>
                    )}
                  </View>
                )}


                <Text style={styles.feeNote}>Loan period: 7 days</Text>

                <Text style={styles.feeNote}>
                  Late return fee: €{LATE_FEE_PER_DAY.toFixed(2)} per day overdue
                </Text>

                <Pressable
                  style={styles.borrowButton}
                  onPress={handleBorrow}
                >
                  <Text style={styles.borrowText}>
                    Confirm Borrow (7-Day Loan)
                  </Text>
                </Pressable>
              </>
            ) : (
              <View style={styles.reserveBox}>
                {book.dueDate ? (
                  <Text style={styles.dueNote}>
                    Expected back by: {book.dueDate}
                  </Text>
                ) : null}

                <Text style={styles.feeNote}>
                  Reservation fee: €{RESERVATION_FEE.toFixed(2)}
                </Text>

                {book.reservedByUid ? (
                  <Text style={styles.reservedBadge}>
                    Reserved by: {book.reservedByEmail || book.reservedBy || "Member"}
                  </Text>
                ) : (
                  <Pressable
                    style={styles.reserveButton}
                    onPress={handleReserve}
                  >
                    <Text style={styles.reserveText}>
                      Reserve This Book (€{RESERVATION_FEE.toFixed(2)})
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            <Pressable
              style={styles.backButton}
              onPress={() => router.back()}
            >
              <Text style={styles.backText}>Back to Search</Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#F7F3ED" },
  body: { flex: 1, padding: 20 },
  card: { backgroundColor: "#FFFFFF", padding: 18, borderRadius: 10 },
  title: { fontSize: 24, fontWeight: "bold", color: "#2E2E2E" },
  author: { fontSize: 16, color: "#555555", marginTop: 4, marginBottom: 12 },
  description: {
    fontSize: 15,
    color: "#2E2E2E",
    lineHeight: 22,
    marginBottom: 14,
  },
  status: { fontSize: 16, fontWeight: "bold", marginBottom: 16 },
  label: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#2E2E2E",
    marginBottom: 8,
  },
  row: { flexDirection: "row", gap: 10, marginBottom: 16 },
  choiceBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: "#B08463",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  choiceSelected: { backgroundColor: "#B08463" },
  choiceText: { color: "#B08463", fontWeight: "bold" },
  choiceTextSelected: { color: "#FFFFFF" },
  addressBox: {
    backgroundColor: "#F7F3ED",
    padding: 12,
    borderRadius: 8,
    marginBottom: 14,
  },
  addressInput: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E5E5",
    borderRadius: 8,
    padding: 10,
    color: "#2E2E2E",
  },
  addressWarning: {
    color: "#D32F2F",
    fontSize: 14,
    marginBottom: 8,
  },
  feeNote: {
    fontSize: 14,
    color: "#2E2E2E",
    fontWeight: "bold",
    marginBottom: 10,
  },
  borrowButton: {
    backgroundColor: "#2E7D32",
    padding: 15,
    borderRadius: 8,
    alignItems: "center",
  },
  borrowText: { color: "#FFFFFF", fontSize: 16, fontWeight: "bold" },
  reserveBox: { marginTop: 4, marginBottom: 8 },
  dueNote: { fontSize: 14, color: "#555555", marginBottom: 8 },
  reserveButton: {
    backgroundColor: "#B08463",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
  },
  reserveText: { color: "#FFFFFF", fontSize: 16, fontWeight: "bold" },
  reservedBadge: {
    backgroundColor: "#F7F3ED",
    color: "#B08463",
    fontWeight: "bold",
    padding: 12,
    borderRadius: 8,
    textAlign: "center",
  },
  backButton: { marginTop: 14, alignItems: "center", padding: 10 },
  backText: { color: "#B08463", fontWeight: "bold" },
});

