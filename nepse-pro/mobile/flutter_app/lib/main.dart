import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'providers/market_provider.dart';
import 'screens/dashboard/dashboard_screen.dart';
import 'screens/ipo/ipo_screen.dart';
import 'screens/market/market_screen.dart';
import 'screens/portfolio/portfolio_screen.dart';
import 'screens/profile/profile_screen.dart';
import 'screens/scanner/scanner_screen.dart';
import 'screens/signals/signals_screen.dart';
import 'services/api_service.dart';

void main() {
  runApp(
    ChangeNotifierProvider(
      create: (_) => MarketProvider(ApiService())..refresh(),
      child: const NepseProApp(),
    ),
  );
}

class NepseProApp extends StatelessWidget {
  const NepseProApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'NEPSE PRO',
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark().copyWith(
        scaffoldBackgroundColor: const Color(0xFF0B1120),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFF38BDF8),
          secondary: Color(0xFF10B981),
          surface: Color(0xFF111A2E),
        ),
      ),
      home: const HomeShell(),
    );
  }
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tab = 0;

  static const _screens = [
    DashboardScreen(),
    MarketScreen(),
    ScannerScreen(),
    PortfolioScreen(),
    SignalsScreen(),
    IpoScreen(),
    ProfileScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('NEPSE PRO'),
        backgroundColor: const Color(0xFF0E1628),
      ),
      body: _screens[_tab],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab < 5 ? _tab : 0,
        backgroundColor: const Color(0xFF0E1628),
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.dashboard_outlined), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.candlestick_chart_outlined), label: 'Market'),
          NavigationDestination(icon: Icon(Icons.filter_alt_outlined), label: 'Scan'),
          NavigationDestination(icon: Icon(Icons.work_outline), label: 'Portfolio'),
          NavigationDestination(icon: Icon(Icons.trending_up), label: 'Signals'),
        ],
      ),
    );
  }
}
