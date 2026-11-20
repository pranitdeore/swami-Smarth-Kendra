import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { I18nProvider, useI18n } from "./src/i18n";
import { colors } from "./src/theme";
import { HomeScreen } from "./src/screens/HomeScreen";
import { PahareScreen } from "./src/screens/PahareScreen";
import { ParayanScreen } from "./src/screens/ParayanScreen";
import { AartiScreen } from "./src/screens/AartiScreen";
import { LookupScreen } from "./src/screens/LookupScreen";
import { ManagementHomeScreen, ManagementLoginScreen } from "./src/screens/ManagementScreens";
import type { RootStackParamList } from "./src/navigation";

const Stack = createNativeStackNavigator<RootStackParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.ivory,
    card: colors.ivory,
    text: colors.brown,
    border: colors.border,
    primary: colors.saffron,
  },
};

function RootNavigator() {
  const { t, lang } = useI18n();
  return (
    <NavigationContainer theme={navTheme} documentTitle={{ enabled: false }}>
      <StatusBar style="dark" />
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: colors.ivory },
          headerTintColor: colors.brown,
          headerTitleStyle: { fontWeight: "600" },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.ivory },
        }}
      >
        <Stack.Screen name="Home" component={HomeScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Pahare" component={PahareScreen} options={{ title: t("pahare.title") }} />
        <Stack.Screen name="Parayan" component={ParayanScreen} options={{ title: t("parayan.title") }} />
        <Stack.Screen name="Aarti" component={AartiScreen} options={{ title: t("aarti.title") }} />
        <Stack.Screen name="Lookup" component={LookupScreen} options={{ title: t("lookup.title") }} />
        <Stack.Screen
          name="ManagementLogin"
          component={ManagementLoginScreen}
          options={{ title: t("management.loginTitle") }}
        />
        <Stack.Screen
          name="ManagementHome"
          component={ManagementHomeScreen}
          options={{ title: t("management.dashboard"), headerBackVisible: false }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <RootNavigator />
      </I18nProvider>
    </SafeAreaProvider>
  );
}
