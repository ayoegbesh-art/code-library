import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  Alert,
} from "react-native";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  updateDoc,
  getDoc,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import PageHeader from "../Components/PageHeader";

type BorrowedBook = {
  id: string;
  title: string;
  author: string;
  borrowedBy?: string;
  borrowedByUid?: string;
  deliveryMethod?: string;
  dueDate?: string;
  reservedBy?: string;
  reservationFee?: number;
};

export default function MyBooksScreen() {
  const [borrowedBooks, setBorrowedBooks] = useState<BorrowedBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [returningId, setReturningId] = useState<string | null>(null);

  async function loadBorrowedBooks() {
    const user = auth.currentUser;

    if (!user) {
      setBorrowedBooks([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const booksRef = collection(db, "books");

     
      const uidQuery = query(
        booksRef,
        where("borrowedByUid", "==", user.uid)
      );

  
      const emailQuery = query(
        booksRef,
        where("borrowedBy", "==", user.email)
      );

      const [uidSnapshot, emailSnapshot] = await Promise.all([
        getDocs(uidQuery),
        user.email ? getDocs(emailQuery) : Promise.resolve(null),
      ]);

      const bookMap = new Map<string, BorrowedBook>();

      uidSnapshot.docs.forEach((item) => {
        bookMap.set(item.id, {
          id: item.id,
          ...item.data(),
        } as BorrowedBook);
      });

      emailSnapshot?.docs.forEach((item) => {
        bookMap.set(item.id, {
          id: item.id,
          ...item.data(),
        } as BorrowedBook);
      });

      setBorrowedBooks(Array.from(bookMap.values()));
    } catch (error) {
      console.log("Error loading your borrowed books:", error);
      Alert.alert("Error", "Could not load your borrowed books.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(() => {
      loadBorrowedBooks();
    });

    return unsubscribe;
  }, []);

  function getDueReminder(dueDate?: string) {
    if (!dueDate) return null;

    const due = new Date(dueDate);

    if (Number.isNaN(due.getTime())) return null;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    due.setHours(0, 0, 0, 0);

    const diffDays = Math.ceil(
      (due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (diffDays < 0) {
      return { text: "Overdue! Please return soon", urgent: true };
    }

    if (diffDays <= 3) {
      return {
        text: `Due soon (${diffDays} day(s) left)`,
        urgent: true,
      };
    }

    return {
      text: `Due back: ${dueDate} (${diffDays} days left)`,
      urgent: false,
    };
  }

  async function returnBook(bookId: string) {
    const user = auth.currentUser;

    if (!user) {
      Alert.alert("Sign in required", "Please sign in to return a book.");
      return;
    }

    setReturningId(bookId);

    try {
      const bookRef = doc(db, "books", bookId);
      const bookSnapshot = await getDoc(bookRef);

      if (!bookSnapshot.exists()) {
        Alert.alert("Not found", "This book could not be found.");
        return;
      }

      const book = bookSnapshot.data();

      
      const isOwner =
        book.borrowedByUid === user.uid ||
        (!book.borrowedByUid &&
          !!user.email &&
          book.borrowedBy === user.email);

      if (!isOwner) {
        Alert.alert(
          "Not allowed",
          "You can only return books borrowed by your own account."
        );
        await loadBorrowedBooks();
        return;
      }

      await updateDoc(bookRef, {
        available: true,
        deliveryMethod: "",
        deliveryAddress: "",
        borrowedBy: "",
        borrowedByUid: "",
        dueDate: "",
        borrowingFee: 0,
        lateFeePerDay: 0,
      });

      Alert.alert("Returned", "The book has been returned successfully.");
      await loadBorrowedBooks();
    } catch (error) {
      console.log("Error returning book:", error);
      Alert.alert(
        "Error",
        "Could not return this book. Please try again."
      );
    } finally {
      setReturningId(null);
    }
  }

  return (
    <View style={styles.container}>
      <PageHeader title="My Books" />

      <View style={styles.body}>
        {loading ? (
          <Text style={styles.info}>Loading your borrowed books...</Text>
        ) : !auth.currentUser ? (
          <Text style={styles.info}>Please sign in to see your books.</Text>
        ) : (
          <FlatList
            data={borrowedBooks}
            keyExtractor={(item) => item.id}
            onRefresh={loadBorrowedBooks}
            refreshing={loading}
            renderItem={({ item }) => {
              const reminder = getDueReminder(item.dueDate);

              return (
                <View style={styles.card}>
                  <Text style={styles.bookTitle}>{item.title}</Text>
                  <Text style={styles.author}>{item.author}</Text>

                  {item.deliveryMethod ? (
                    <Text style={styles.method}>
                      Method: {item.deliveryMethod}
                    </Text>
                  ) : null}

                  {reminder ? (
                    <Text
                      style={[
                        styles.dueBadge,
                        {
                          color: reminder.urgent ? "#D32F2F" : "#2E7D32",
                        },
                      ]}
                    >
                      {reminder.text}
                    </Text>
                  ) : null}

                  {item.reservedBy ? (
                    <Text style={styles.reserveNotice}>
                      Reserved by {item.reservedBy} (€
                      {(item.reservationFee ?? 5).toFixed(2)} fee)
                    </Text>
                  ) : null}

                  <Pressable
                    style={[
                      styles.returnButton,
                      returningId === item.id && styles.disabledButton,
                    ]}
                    disabled={returningId === item.id}
                    onPress={() => returnBook(item.id)}
                  >
                    <Text style={styles.returnText}>
                      {returningId === item.id
                        ? "Returning..."
                        : "Return Book"}
                    </Text>
                  </Pressable>
                </View>
              );
            }}
            ListEmptyComponent={
              <Text style={styles.info}>
                You have no borrowed books right now.
              </Text>
            }
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F7F3ED",
  },
  body: {
    flex: 1,
    padding: 20,
  },
  info: {
    color: "#555555",
    fontSize: 15,
  },
  card: {
    backgroundColor: "#FFFFFF",
    padding: 15,
    borderRadius: 8,
    marginBottom: 12,
  },
  bookTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#2E2E2E",
  },
  author: {
    fontSize: 15,
    color: "#555555",
    marginTop: 2,
  },
  method: {
    fontSize: 14,
    color: "#B08463",
    marginTop: 6,
    fontWeight: "bold",
  },
  dueBadge: {
    fontSize: 14,
    fontWeight: "bold",
    marginTop: 4,
  },
  reserveNotice: {
    fontSize: 13,
    color: "#555555",
    fontStyle: "italic",
    marginTop: 4,
  },
  returnButton: {
    backgroundColor: "#B08463",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 12,
  },
  disabledButton: {
    opacity: 0.6,
  },
  returnText: {
    color: "#FFFFFF",
    fontWeight: "bold",
    fontSize: 15,
  },
});
