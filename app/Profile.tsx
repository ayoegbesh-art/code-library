import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  Alert,
} from "react-native";

import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  EmailAuthProvider,
  reauthenticateWithCredential,
  deleteUser,
} from "firebase/auth";

import {
  doc,
  getDoc,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";

import { auth, db } from "../firebase";
import PageHeader from "../Components/PageHeader";

export default function ProfileScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [homeAddress, setHomeAddress] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [userEmail, setUserEmail] = useState<string | null>(
    auth.currentUser?.email ?? null
  );

  const [message, setMessage] = useState("");
  const [isRegistering, setIsRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [deleteMode, setDeleteMode] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function loadAddress(uid: string) {
    try {
      const snapshot = await getDoc(doc(db, "users", uid));
      if (snapshot.exists()) {
        setHomeAddress(snapshot.data().homeAddress || "");
      }
    } catch (error) {
      console.log("Could not load address:", error);
    }
  }

  async function handleRegister() {
    setMessage("");

    if (
      !fullName.trim() ||
      !email.trim() ||
      !homeAddress.trim() ||
      !password ||
      !confirmPassword
    ) {
      setMessage("Please complete all fields.");
      return;
    }

    if (password.length < 6) {
      setMessage("Password must contain at least 6 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      await updateProfile(cred.user, {
        displayName: fullName.trim(),
      });

      await setDoc(doc(db, "users", cred.user.uid), {
        fullName: fullName.trim(),
        email: cred.user.email,
        homeAddress: homeAddress.trim(),
      });

      setUserEmail(cred.user.email);
      setMessage("Account created successfully!");
    } catch (error: any) {
      console.log("Registration error:", error);

      if (error.code === "auth/email-already-in-use") {
        setIsRegistering(false);
        setPassword("");
        setConfirmPassword("");
        setShowPassword(false);
        setShowConfirmPassword(false);
        setMessage(
          "This email is already registered. Please enter your password to log in."
        );
      } else if (error.code === "auth/invalid-email") {
        setMessage("Please enter a valid email address.");
      } else if (error.code === "auth/weak-password") {
        setMessage("Please choose a stronger password.");
      } else {
        setMessage(error.message || "Registration failed.");
      }
    }
  }

  async function handleLogin() {
    setMessage("");

    if (!email.trim() || !password) {
      setMessage("Please enter your email and password.");
      return;
    }

    try {
      const cred = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );

      setUserEmail(cred.user.email);
      await loadAddress(cred.user.uid);
      setMessage("Logged in successfully!");
    } catch (error: any) {
      if (
        error.code === "auth/invalid-credential" ||
        error.code === "auth/wrong-password" ||
        error.code === "auth/user-not-found"
      ) {
        setMessage("Incorrect email or password. Please try again.");
      } else {
        setMessage(error.message || "Login failed.");
      }
    }
  }

  async function handleSaveAddress() {
    const user = auth.currentUser;

    if (!user) {
      setMessage("Please log in first.");
      return;
    }

    if (!homeAddress.trim()) {
      setMessage("Please enter your home address.");
      return;
    }

    try {
      await setDoc(
        doc(db, "users", user.uid),
        {
          email: user.email,
          fullName: user.displayName || "",
          homeAddress: homeAddress.trim(),
        },
        { merge: true }
      );

      setMessage("Home address saved successfully!");
    } catch (error: any) {
      console.log("Address save error:", error);
      setMessage(error.message || "Could not save your address.");
    }
  }

  async function handleLogout() {
    try {
      await signOut(auth);
      setUserEmail(null);
      setHomeAddress("");
      setDeleteMode(false);
      setDeletePassword("");
      setMessage("Signed out.");
    } catch (error: any) {
      setMessage(error.message || "Logout failed.");
    }
  }

  
async function handleDeleteAccount() {
  const user = auth.currentUser;

  if (!user || !user.email) {
    setMessage("Please log in before deleting your account.");
    return;
  }

  if (!deletePassword) {
    setMessage("Enter your password to confirm account deletion.");
    return;
  }

  setDeleting(true);
  setMessage("");

  try {
   
    const booksSnapshot = await getDocs(collection(db, "books"));

    const hasActiveBook = booksSnapshot.docs.some((bookDoc) => {
      const book = bookDoc.data();

      const isBorrowedByUser =
        book.borrowedByUid === user.uid ||
        book.borrowedBy === user.email;

      const isReservedByUser =
        book.reservedByUid === user.uid ||
        book.reservedBy === user.email;

      const isCurrentlyBorrowed = book.available === false;
      const isCurrentlyReserved =
        !!book.reservedByUid || !!book.reservedBy;

      return (
        (isBorrowedByUser && isCurrentlyBorrowed) ||
        (isReservedByUser && isCurrentlyReserved)
      );
    });

    if (hasActiveBook) {
      setMessage(
        "You still have a borrowed or reserved book. Please return your borrowed books and clear your reservations before deleting your account."
      );
      return;
    }

   
    const credential = EmailAuthProvider.credential(
      user.email,
      deletePassword
    );

    await reauthenticateWithCredential(user, credential);

  
    const profileRef = doc(db, "users", user.uid);
    const profileSnapshot = await getDoc(profileRef);

    const oldProfile = profileSnapshot.exists()
      ? profileSnapshot.data()
      : null;

    // Delete the profile first, while the member is still signed in.
    await deleteDoc(profileRef);

    try {
      await deleteUser(user);
    } catch (deleteError) {
      // Restore the profile if Firebase account deletion fails.
      if (oldProfile) {
        await setDoc(profileRef, oldProfile);
      }
      throw deleteError;
    }

    setUserEmail(null);
    setHomeAddress("");
    setPassword("");
    setDeletePassword("");
    setDeleteMode(false);
    setMessage("Your account has been deleted.");
  } catch (error: any) {
    console.log("Account deletion error:", error);

    if (
      error.code === "auth/invalid-credential" ||
      error.code === "auth/wrong-password"
    ) {
      setMessage("The password is incorrect. Please try again.");
    } else if (error.code === "auth/requires-recent-login") {
      setMessage(
        "Please log out, log back in, and try deleting your account again."
      );
    } else {
      setMessage(error.message || "Could not delete your account.");
    }
  } finally {
    setDeleting(false);
  }
};


  return (
    <View style={styles.container}>
      <PageHeader title="Profile" />

      <View style={styles.body}>
        {userEmail ? (
          <>
            <Text style={styles.welcome}>
              Signed in as: {userEmail}
            </Text>

            <Text style={styles.label}>Home address</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your home address"
              value={homeAddress}
              onChangeText={setHomeAddress}
              multiline
            />

            <Pressable
              style={styles.button}
              onPress={handleSaveAddress}
            >
              <Text style={styles.buttonText}>Save Home Address</Text>
            </Pressable>

            <Pressable
              style={styles.secondaryButton}
              onPress={handleLogout}
            >
              <Text style={styles.secondaryText}>Log Out</Text>
            </Pressable>

            {!deleteMode ? (
              <Pressable
                style={styles.deleteButton}
                onPress={() => {
                  setDeleteMode(true);
                  setMessage("");
                }}
              >
                <Text style={styles.deleteText}>Delete Account</Text>
              </Pressable>
            ) : (
              <View style={styles.deleteBox}>
                <Text style={styles.deleteHeading}>
                  Delete your account?
                </Text>

                <Text style={styles.deleteWarning}>
                  This action is permanent. Enter your password to confirm.
                  You must return borrowed books and clear reservations first.
                </Text>

                <TextInput
                  style={styles.input}
                  placeholder="Enter your password"
                  secureTextEntry
                  value={deletePassword}
                  onChangeText={setDeletePassword}
                />

                <Pressable
                  style={styles.deleteButton}
                  onPress={handleDeleteAccount}
                  disabled={deleting}
                >
                  <Text style={styles.deleteText}>
                    {deleting ? "Deleting..." : "Confirm Delete Account"}
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.secondaryButton}
                  onPress={() => {
                    setDeleteMode(false);
                    setDeletePassword("");
                    setMessage("");
                  }}
                  disabled={deleting}
                >
                  <Text style={styles.secondaryText}>Cancel</Text>
                </Pressable>
              </View>
            )}
          </>
        ) : (
          <>
            <Text style={styles.heading}>
              {isRegistering ? "Create Your Account" : "Member Account"}
            </Text>

            {isRegistering && (
              <>
                <Text style={styles.label}>Full name</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter your full name"
                  value={fullName}
                  onChangeText={setFullName}
                />

                <Text style={styles.label}>Home address</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Enter your home address"
                  value={homeAddress}
                  onChangeText={setHomeAddress}
                  multiline
                />
              </>
            )}

            <Text style={styles.label}>Email address</Text>
            <TextInput
              style={styles.input}
              placeholder="Enter your email address"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />

            <Text style={styles.label}>Password</Text>
            <View style={styles.passwordContainer}>
              <TextInput
                style={styles.passwordInput}
                placeholder="Enter your password"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
              />
              <Pressable onPress={() => setShowPassword(!showPassword)}>
                <Text style={styles.showText}>
                  {showPassword ? "Hide" : "Show"}
                </Text>
              </Pressable>
            </View>

            {isRegistering && (
              <>
                <Text style={styles.hint}>
                  Use at least 6 characters.
                </Text>

                <Text style={styles.label}>Confirm Password</Text>
                <View style={styles.passwordContainer}>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder="Re-enter your password"
                    secureTextEntry={!showConfirmPassword}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                  />
                  <Pressable
                    onPress={() =>
                      setShowConfirmPassword(!showConfirmPassword)
                    }
                  >
                    <Text style={styles.showText}>
                      {showConfirmPassword ? "Hide" : "Show"}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}

            <Pressable
              style={styles.button}
              onPress={isRegistering ? handleRegister : handleLogin}
            >
              <Text style={styles.buttonText}>
                {isRegistering ? "Register" : "Log In"}
              </Text>
            </Pressable>

            <Pressable
              style={styles.secondaryButton}
              onPress={() => {
                setIsRegistering(!isRegistering);
                setMessage("");
                setPassword("");
                setConfirmPassword("");
                setShowPassword(false);
                setShowConfirmPassword(false);
              }}
            >
              <Text style={styles.secondaryText}>
                {isRegistering
                  ? "Already have an account? Log In"
                  : "Create Account"}
              </Text>
            </Pressable>
          </>
        )}

        {message ? (
          <Text style={styles.feedback}>{message}</Text>
        ) : null}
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
    padding: 20,
  },
  heading: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#2E2E2E",
    marginBottom: 18,
  },
  label: {
    fontSize: 15,
    fontWeight: "bold",
    color: "#2E2E2E",
    marginBottom: 6,
  },
  welcome: {
    fontSize: 18,
    color: "#2E2E2E",
    marginBottom: 16,
  },
  input: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E5E5",
    padding: 12,
    borderRadius: 8,
    marginBottom: 14,
  },
  passwordContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E5E5E5",
    borderRadius: 8,
    paddingHorizontal: 12,
    marginBottom: 6,
  },
  passwordInput: {
    flex: 1,
    paddingVertical: 12,
  },
  showText: {
    color: "#B08463",
    fontWeight: "bold",
    padding: 6,
  },
  hint: {
    fontSize: 13,
    color: "#777777",
    marginBottom: 14,
  },
  button: {
    backgroundColor: "#B08463",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 12,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  secondaryButton: {
    borderWidth: 1,
    borderColor: "#B08463",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 10,
  },
  secondaryText: {
    color: "#B08463",
    fontSize: 16,
    fontWeight: "bold",
  },
  deleteButton: {
    backgroundColor: "#B3261E",
    padding: 14,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 14,
  },
  deleteText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
  deleteBox: {
    marginTop: 18,
    padding: 14,
    backgroundColor: "#FCEEEE",
    borderRadius: 8,
  },
  deleteHeading: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#B3261E",
    marginBottom: 8,
  },
  deleteWarning: {
    color: "#2E2E2E",
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  feedback: {
    marginTop: 14,
    fontSize: 15,
    color: "#2E7D32",
    fontWeight: "bold",
  },
});
